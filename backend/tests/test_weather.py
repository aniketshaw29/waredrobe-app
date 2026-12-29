from __future__ import annotations

import httpx

from app.services.weather_service import (
    GEOCODING_URL,
    WeatherService,
    describe_weather_code,
)

PLACE = {
    "name": "Bengaluru",
    "admin1": "Karnataka",
    "country": "India",
    "latitude": 12.97,
    "longitude": 77.59,
}


def make_fetcher(*, place=PLACE, current=None, error=None, fail_url=None):
    calls = []

    def fetcher(url, params):
        calls.append((url, params))
        if error and (fail_url is None or fail_url in url):
            raise error
        if "geocoding" in url:
            return {"results": [place] if place else []}
        return {
            "current": current
            or {
                "temperature_2m": 24.4,
                "relative_humidity_2m": 65,
                "apparent_temperature": 26.1,
                "precipitation": 0.0,
                "weather_code": 2,
                "wind_speed_10m": 12.2,
            }
        }

    return fetcher, calls


def test_describe_weather_code():
    assert describe_weather_code(0) == ("Clear sky", False)
    assert describe_weather_code(2) == ("Partly cloudy", False)
    assert describe_weather_code(61) == ("Light rain", True)
    assert describe_weather_code(95) == ("Thunderstorm", True)
    assert describe_weather_code(1234)[0] == "Unsettled conditions"
    assert describe_weather_code(None)[0] == "Unknown conditions"


def test_get_weather_maps_api_response():
    fetcher, calls = make_fetcher()
    result = WeatherService(fetcher=fetcher).get_weather("Bengaluru")
    assert result.available is True
    assert result.message is None
    weather = result.weather
    assert weather.source == "auto"
    assert weather.location == "Bengaluru, Karnataka, India"
    assert weather.temperature_c == 24.4
    assert weather.feels_like_c == 26.1
    assert weather.humidity == 65.0
    assert weather.wind_kph == 12.2
    assert weather.precipitation_mm == 0.0
    assert weather.condition == "Partly cloudy"
    assert weather.is_rainy is False
    assert "Partly cloudy" in weather.summary
    assert "24°C" in weather.summary
    assert "humidity 65%" in weather.summary
    assert "wind 12 km/h" in weather.summary
    # Geocoding called first, then forecast with coordinates
    assert calls[0][0] == GEOCODING_URL
    assert calls[1][1]["latitude"] == 12.97
    assert calls[1][1]["longitude"] == 77.59


def test_get_weather_detects_rain():
    current = {
        "temperature_2m": 18,
        "relative_humidity_2m": 90,
        "apparent_temperature": 17,
        "precipitation": 4.2,
        "weather_code": 63,
        "wind_speed_10m": 20,
    }
    fetcher, _ = make_fetcher(current=current)
    weather = WeatherService(fetcher=fetcher).get_weather("London").weather
    assert weather.is_rainy is True
    assert weather.condition == "Rain"
    assert "precipitation 4.2 mm" in weather.summary


def test_get_weather_detects_rain_from_precipitation_even_with_clear_code():
    current = {
        "temperature_2m": 20,
        "relative_humidity_2m": 80,
        "apparent_temperature": 20,
        "precipitation": 0.6,
        "weather_code": 1,
        "wind_speed_10m": 5,
    }
    fetcher, _ = make_fetcher(current=current)
    weather = WeatherService(fetcher=fetcher).get_weather("Pune").weather
    assert weather.is_rainy is True


def test_unknown_location_returns_unavailable():
    fetcher, _ = make_fetcher(place=None)
    result = WeatherService(fetcher=fetcher).get_weather("Atlantis")
    assert result.available is False
    assert result.weather.source == "auto"
    assert "couldn't find" in result.message.lower()
    assert "Atlantis" in result.weather.summary


def test_empty_location_returns_unavailable():
    fetcher, calls = make_fetcher()
    result = WeatherService(fetcher=fetcher).get_weather("   ")
    assert result.available is False
    assert calls == []
    assert "Enter a location" in result.message


def test_network_error_returns_unavailable():
    fetcher, _ = make_fetcher(error=httpx.ConnectTimeout("timed out"))
    result = WeatherService(fetcher=fetcher).get_weather("Delhi")
    assert result.available is False
    assert "unavailable" in result.message.lower()


def test_malformed_forecast_returns_unavailable():
    def fetcher(url, params):
        if "geocoding" in url:
            return {"results": [PLACE]}
        return {"unexpected": True}

    result = WeatherService(fetcher=fetcher).get_weather("Delhi")
    assert result.available is False
    assert result.weather.source == "auto"


def test_weather_endpoint(client, monkeypatch):
    from app.schemas.weather import WeatherContext, WeatherResponse

    def fake_get_weather(self, location):
        return WeatherResponse(
            available=True,
            weather=WeatherContext(source="auto", location=f"{location}, India", temperature_c=30, summary="Clear sky, 30°C"),
        )

    monkeypatch.setattr(WeatherService, "get_weather", fake_get_weather)
    response = client.get("/api/weather", params={"location": "Mumbai"})
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert body["weather"]["temperature_c"] == 30
    assert client.get("/api/weather").status_code == 422
