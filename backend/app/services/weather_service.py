"""Live weather via Open-Meteo (free, no API key required)."""
from __future__ import annotations

import logging
from typing import Callable

import httpx

from app.schemas.weather import WeatherContext, WeatherResponse

logger = logging.getLogger("vestiaire.weather")

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

Fetcher = Callable[[str, dict], dict]

# WMO weather codes -> (label, is_rainy)
_WMO_CODES: dict[int, tuple[str, bool]] = {
    0: ("Clear sky", False),
    1: ("Mainly clear", False),
    2: ("Partly cloudy", False),
    3: ("Overcast", False),
    45: ("Fog", False),
    48: ("Rime fog", False),
    51: ("Light drizzle", True),
    53: ("Drizzle", True),
    55: ("Dense drizzle", True),
    56: ("Freezing drizzle", True),
    57: ("Dense freezing drizzle", True),
    61: ("Light rain", True),
    63: ("Rain", True),
    65: ("Heavy rain", True),
    66: ("Freezing rain", True),
    67: ("Heavy freezing rain", True),
    71: ("Light snow", False),
    73: ("Snow", False),
    75: ("Heavy snow", False),
    77: ("Snow grains", False),
    80: ("Light rain showers", True),
    81: ("Rain showers", True),
    82: ("Violent rain showers", True),
    85: ("Snow showers", False),
    86: ("Heavy snow showers", False),
    95: ("Thunderstorm", True),
    96: ("Thunderstorm with hail", True),
    99: ("Severe thunderstorm with hail", True),
}


def describe_weather_code(code: int | None) -> tuple[str, bool]:
    if code is None:
        return "Unknown conditions", False
    return _WMO_CODES.get(int(code), ("Unsettled conditions", False))


def _default_fetcher(url: str, params: dict) -> dict:
    response = httpx.get(url, params=params, timeout=8.0)
    response.raise_for_status()
    return response.json()


class WeatherService:
    def __init__(self, fetcher: Fetcher | None = None) -> None:
        self._fetch = fetcher or _default_fetcher

    def geocode(self, location: str) -> dict | None:
        data = self._fetch(GEOCODING_URL, {"name": location, "count": 1, "language": "en", "format": "json"})
        results = data.get("results") or []
        return results[0] if results else None

    def get_weather(self, location: str) -> WeatherResponse:
        cleaned = (location or "").strip()
        if not cleaned:
            return WeatherResponse(
                available=False,
                weather=WeatherContext(
                    source="auto",
                    location=None,
                    summary="No location provided.",
                ),
                message="Enter a location to fetch live weather.",
            )

        try:
            place = self.geocode(cleaned)
            if not place:
                return WeatherResponse(
                    available=False,
                    weather=WeatherContext(
                        source="auto",
                        location=cleaned,
                        summary=f"Could not find location '{cleaned}'.",
                    ),
                    message="We couldn't find that location. Check the spelling or enter the weather manually.",
                )

            forecast = self._fetch(
                FORECAST_URL,
                {
                    "latitude": place["latitude"],
                    "longitude": place["longitude"],
                    "current": "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
                    "wind_speed_unit": "kmh",
                    "timezone": "auto",
                },
            )
            current = forecast.get("current") or {}
            temperature = float(current["temperature_2m"])
            feels_like = float(current.get("apparent_temperature", temperature))
            humidity = float(current["relative_humidity_2m"])
            wind = float(current["wind_speed_10m"])
            precipitation = float(current.get("precipitation") or 0.0)
            code = current.get("weather_code")
            condition, code_is_rainy = describe_weather_code(int(code) if code is not None else None)
            is_rainy = code_is_rainy or precipitation >= 0.2

            summary = (
                f"{condition}, {temperature:.0f}°C (feels like {feels_like:.0f}°C), "
                f"humidity {humidity:.0f}%, wind {wind:.0f} km/h"
            )
            if precipitation > 0:
                summary += f", precipitation {precipitation:.1f} mm"

            name_parts = [str(place.get("name") or cleaned)]
            admin = place.get("admin1")
            if admin and admin != place.get("name"):
                name_parts.append(str(admin))
            country = place.get("country")
            if country:
                name_parts.append(str(country))
            display_name = ", ".join(name_parts)

            return WeatherResponse(
                available=True,
                weather=WeatherContext(
                    source="auto",
                    location=display_name,
                    temperature_c=round(temperature, 1),
                    feels_like_c=round(feels_like, 1),
                    humidity=round(humidity, 1),
                    wind_kph=round(wind, 1),
                    precipitation_mm=round(precipitation, 1),
                    condition=condition,
                    summary=summary,
                    is_rainy=is_rainy,
                ),
            )
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            logger.warning("Weather lookup failed for %r: %s", cleaned, exc)
            return WeatherResponse(
                available=False,
                weather=WeatherContext(
                    source="auto",
                    location=cleaned,
                    summary="Live weather is unavailable right now.",
                ),
                message="Live weather is unavailable right now. Generate outfits anyway, or enter the weather manually.",
            )
