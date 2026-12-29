"""AI outfit recommendation orchestration: weather, wardrobe context, validation, history."""
from __future__ import annotations

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.gemini_client import GeminiClient
from app.ai.outfit_recommender import OutfitRecommender
from app.ai.recommendation_validator import validate_recommendations
from app.core.config import Settings
from app.core.constants import DRESS_PREFERENCES, REQUIRED_CATEGORIES
from app.core.exceptions import AIProviderError, BadRequestError
from app.models import ClothingItem, RecommendationHistory
from app.repositories.clothing_repository import ClothingRepository
from app.repositories.history_repository import HistoryRepository
from app.schemas.recommendation import (
    RecommendationHistoryRead,
    RecommendationRequest,
    RecommendationResponse,
)
from app.schemas.weather import WeatherContext
from app.services.settings_service import SettingsService
from app.services.weather_service import WeatherService

_TEMP_UNIT_RE = re.compile(r"(-?\d+(?:\.\d+)?)\s*(?:°|º|deg(?:rees?)?)?\s*([cf])\b", re.IGNORECASE)
_TEMP_PLAIN_RE = re.compile(r"(-?\d+(?:\.\d+)?)\s*(?:°|º|degrees?)\b", re.IGNORECASE)
_RAIN_WORDS = ("rain", "drizzle", "shower", "storm", "thunder", "monsoon", "wet")


def parse_manual_weather(text: str, location: str | None = None) -> WeatherContext:
    cleaned = " ".join(text.split()).strip()
    lower = cleaned.lower()
    is_rainy = any(word in lower for word in _RAIN_WORDS)

    temperature_c: float | None = None
    match = _TEMP_UNIT_RE.search(cleaned)
    if match:
        value = float(match.group(1))
        unit = match.group(2).lower()
        temperature_c = value if unit == "c" else (value - 32.0) * 5.0 / 9.0
    else:
        plain = _TEMP_PLAIN_RE.search(cleaned)
        if plain:
            temperature_c = float(plain.group(1))

    summary = cleaned or "No weather details provided — assume mild, comfortable weather."
    return WeatherContext(
        source="manual",
        location=location,
        temperature_c=round(temperature_c, 1) if temperature_c is not None else None,
        condition="Manual input",
        summary=summary,
        is_rainy=is_rainy,
    )


class RecommendationService:
    def __init__(
        self,
        db: Session,
        settings: Settings,
        client: GeminiClient,
        weather_service: WeatherService | None = None,
    ) -> None:
        self.db = db
        self.settings = settings
        self.client = client
        self.clothing_repo = ClothingRepository(db)
        self.history_repo = HistoryRepository(db)
        self.settings_service = SettingsService(db, settings)
        self.weather_service = weather_service or WeatherService()

    # ------------------------------------------------------------------
    # Context resolution
    # ------------------------------------------------------------------
    def _resolve_occasion(self, payload: RecommendationRequest) -> str:
        if payload.occasion == "Custom occasion":
            if not payload.custom_occasion:
                raise BadRequestError("Please describe the custom occasion.")
            return payload.custom_occasion
        return payload.occasion

    def _resolve_group(self, payload: RecommendationRequest) -> str:
        if payload.group_type == "Custom group":
            if not payload.custom_group:
                raise BadRequestError("Please describe the custom group.")
            return payload.custom_group
        return payload.group_type

    def _resolve_weather(self, payload: RecommendationRequest) -> tuple[WeatherContext, str | None]:
        default_location = str(self.settings_service.get_value("default_location", "") or "").strip()
        location = (payload.location or default_location or "").strip()

        if payload.weather_mode == "manual":
            if payload.manual_weather:
                return parse_manual_weather(payload.manual_weather, location or None), None
            return (
                WeatherContext(
                    source="none",
                    location=location or None,
                    summary="No weather details provided — assume mild, comfortable weather.",
                ),
                None,
            )

        if not location:
            return (
                WeatherContext(
                    source="none",
                    location=None,
                    summary="Weather not specified — assume mild, comfortable weather.",
                ),
                None,
            )

        result = self.weather_service.get_weather(location)
        weather = result.weather
        if not result.available:
            # Still allow generating outfits without live weather
            weather = weather.model_copy(
                update={"source": "none"}
            )
        return weather, result.message

    # ------------------------------------------------------------------
    # Main entry point
    # ------------------------------------------------------------------
    def recommend(self, payload: RecommendationRequest) -> RecommendationResponse:
        occasion = self._resolve_occasion(payload)
        group = self._resolve_group(payload)
        if payload.dress_preference not in DRESS_PREFERENCES:
            raise BadRequestError(
                f"Unknown dress preference '{payload.dress_preference}'. Choose one of: {', '.join(DRESS_PREFERENCES)}."
            )

        wardrobe = list(self.db.scalars(select(ClothingItem)).all())
        if not wardrobe:
            raise BadRequestError("Your wardrobe is empty. Add some clothing items first.")

        present_categories = {item.category for item in wardrobe}
        missing = [category for category in REQUIRED_CATEGORIES if category not in present_categories]
        if missing:
            raise BadRequestError(
                "Your wardrobe needs at least one item in each of these categories before the stylist can build a complete outfit: "
                + ", ".join(missing)
                + "."
            )

        weather, weather_message = self._resolve_weather(payload)
        location_label = (payload.location or weather.location or "").strip() or None

        recommender = OutfitRecommender(self.client)
        batch = recommender.generate(
            wardrobe=wardrobe,
            occasion=occasion,
            group_type=group,
            dress_preference=payload.dress_preference,
            location=location_label or "Not specified",
            weather=weather,
            instructions=payload.additional_instructions,
            count=payload.count,
            exclude_names=payload.exclude_outfit_names,
        )

        wardrobe_by_id = {item.id: item for item in wardrobe}
        outfits, rejected = validate_recommendations(batch, wardrobe_by_id, payload.count)

        if not outfits:
            raise AIProviderError(
                "The stylist couldn't assemble a valid outfit from your wardrobe this time. "
                "This usually means its suggestions referenced items that don't exist — please try again."
            )

        user_preferences = payload.dress_preference
        if payload.additional_instructions:
            user_preferences += f" — {payload.additional_instructions}"

        recommendation_payload = {
            "outfits": [outfit.model_dump(mode="json") for outfit in outfits],
            "weather": weather.model_dump(),
            "occasion": occasion,
            "location": location_label,
            "group_type": group,
            "dress_preference": payload.dress_preference,
            "additional_instructions": payload.additional_instructions,
            "count": payload.count,
            "rejected_count": rejected,
        }

        history = RecommendationHistory(
            occasion=occasion,
            location=location_label,
            weather_context=weather.model_dump(),
            group_type=group,
            user_preferences=user_preferences,
            recommendation_json=recommendation_payload,
        )
        history = self.history_repo.add(history)

        return RecommendationResponse(
            history_id=history.id,
            occasion=occasion,
            location=location_label,
            weather=weather,
            outfits=outfits,
            rejected_count=rejected,
            message=weather_message,
        )

    # ------------------------------------------------------------------
    # History
    # ------------------------------------------------------------------
    def list_history(self, limit: int = 20) -> list[RecommendationHistoryRead]:
        return [RecommendationHistoryRead.model_validate(entry) for entry in self.history_repo.list_recent(limit)]

    def get_history(self, history_id: int) -> RecommendationHistoryRead:
        from app.core.exceptions import NotFoundError

        entry = self.history_repo.get(history_id)
        if not entry:
            raise NotFoundError("Recommendation history entry not found.")
        return RecommendationHistoryRead.model_validate(entry)
