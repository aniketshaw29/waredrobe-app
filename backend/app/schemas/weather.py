from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class WeatherContext(BaseModel):
    source: Literal["auto", "manual", "none"] = "none"
    location: str | None = None
    temperature_c: float | None = None
    feels_like_c: float | None = None
    humidity: float | None = None
    wind_kph: float | None = None
    precipitation_mm: float | None = None
    condition: str | None = None
    summary: str
    is_rainy: bool = False


class WeatherResponse(BaseModel):
    available: bool
    weather: WeatherContext
    message: str | None = None
