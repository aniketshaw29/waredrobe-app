from __future__ import annotations

from fastapi import APIRouter, Query

from app.schemas.weather import WeatherResponse
from app.services.weather_service import WeatherService

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("", response_model=WeatherResponse)
def get_weather(location: str = Query(min_length=1, max_length=120)) -> WeatherResponse:
    return WeatherService().get_weather(location)
