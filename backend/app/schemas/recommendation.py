from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.clothing import ClothingRead
from app.schemas.weather import WeatherContext


class RecommendationRequest(BaseModel):
    occasion: str = Field(min_length=1, max_length=120)
    custom_occasion: str | None = Field(default=None, max_length=120)
    location: str | None = Field(default=None, max_length=120)
    weather_mode: Literal["auto", "manual"] = "auto"
    manual_weather: str | None = Field(default=None, max_length=400)
    group_type: str = Field(min_length=1, max_length=120)
    custom_group: str | None = Field(default=None, max_length=120)
    dress_preference: str = Field(default="Surprise me", max_length=60)
    additional_instructions: str | None = Field(default=None, max_length=1000)
    count: int = Field(default=3, ge=3, le=5)
    exclude_outfit_names: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("occasion", "group_type", "dress_preference", mode="before")
    @classmethod
    def _strip_required(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("custom_occasion", "custom_group", "location", "manual_weather", "additional_instructions", mode="before")
    @classmethod
    def _clean_optional(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value


class RecommendedOutfitRead(BaseModel):
    name: str
    upper: ClothingRead | None = None
    bottom: ClothingRead | None = None
    footwear: ClothingRead | None = None
    accessories: list[ClothingRead] = Field(default_factory=list)
    layering: list[ClothingRead] = Field(default_factory=list)
    all_items: list[ClothingRead] = Field(default_factory=list)
    why_it_works: str
    colour_coordination: str
    occasion_suitability: str
    weather_suitability: str
    styling_tips: list[str] = Field(default_factory=list)
    rating: float


class RecommendationResponse(BaseModel):
    history_id: int | None = None
    occasion: str
    location: str | None = None
    weather: WeatherContext
    outfits: list[RecommendedOutfitRead]
    rejected_count: int = 0
    message: str | None = None


class RecommendationHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    occasion: str
    location: str | None
    weather_context: WeatherContext
    group_type: str | None
    user_preferences: str | None
    recommendation_json: dict
    created_at: datetime
