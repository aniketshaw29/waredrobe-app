"""Gemini-powered outfit recommendation prompt building and invocation."""
from __future__ import annotations

from app.ai.gemini_client import GeminiClient
from app.ai.schemas import OutfitRecommendationBatchAI
from app.core.constants import CATEGORY_NAMES
from app.models import ClothingItem
from app.prompts import render_prompt
from app.schemas.weather import WeatherContext

_CATEGORY_ORDER = {name: index for index, name in enumerate(CATEGORY_NAMES)}


def format_wardrobe_lines(items: list[ClothingItem]) -> str:
    ordered = sorted(
        items,
        key=lambda item: (
            _CATEGORY_ORDER.get(item.category, len(_CATEGORY_ORDER)),
            item.category,
            item.subcategory or "",
            item.name.lower(),
        ),
    )
    lines: list[str] = []
    for item in ordered:
        colours = item.primary_colour + (f"/{item.secondary_colour}" if item.secondary_colour else "")
        fields = [
            str(item.id),
            item.name,
            item.category,
            item.subcategory or "-",
            colours,
            item.pattern or "-",
            item.style or "-",
            item.season or "-",
            item.fabric or "-",
            item.fit or "-",
            item.sleeve_type or "-",
        ]
        if item.is_favourite:
            fields.append("FAVOURITE")
        lines.append(" | ".join(fields))
    return "\n".join(lines)


def format_weather_for_prompt(weather: WeatherContext) -> str:
    parts = [weather.summary]
    if weather.temperature_c is not None and f"{weather.temperature_c:.0f}°C" not in weather.summary:
        parts.append(f"temperature about {weather.temperature_c:.0f}°C")
    if weather.is_rainy:
        parts.append("rain likely — suggest rain-appropriate choices")
    return "; ".join(parts)


class OutfitRecommender:
    def __init__(self, client: GeminiClient) -> None:
        self.client = client

    def build_prompt(
        self,
        *,
        wardrobe: list[ClothingItem],
        occasion: str,
        group_type: str,
        dress_preference: str,
        location: str,
        weather: WeatherContext,
        instructions: str | None,
        count: int,
        exclude_names: list[str] | None = None,
    ) -> str:
        instruction_text = "None"
        pieces: list[str] = []
        if instructions:
            pieces.append(instructions.strip())
        if exclude_names:
            pieces.append(
                "Avoid repeating these recently suggested outfits or names: "
                + "; ".join(exclude_names[:12])
            )
        if pieces:
            instruction_text = " ".join(pieces)

        return render_prompt(
            "outfit_recommendation",
            occasion=occasion,
            group_type=group_type,
            dress_preference=dress_preference,
            location=location or "Not specified",
            weather=format_weather_for_prompt(weather),
            instructions=instruction_text,
            count=count,
            wardrobe=format_wardrobe_lines(wardrobe),
        )

    def generate(
        self,
        *,
        wardrobe: list[ClothingItem],
        occasion: str,
        group_type: str,
        dress_preference: str,
        location: str,
        weather: WeatherContext,
        instructions: str | None,
        count: int,
        exclude_names: list[str] | None = None,
    ) -> OutfitRecommendationBatchAI:
        prompt = self.build_prompt(
            wardrobe=wardrobe,
            occasion=occasion,
            group_type=group_type,
            dress_preference=dress_preference,
            location=location,
            weather=weather,
            instructions=instructions,
            count=count,
            exclude_names=exclude_names,
        )
        return self.client.generate_structured(prompt=prompt, schema=OutfitRecommendationBatchAI)
