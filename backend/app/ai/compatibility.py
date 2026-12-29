"""Outfit compatibility analysis service."""
from __future__ import annotations

import json

from app.ai.context import compact_item
from app.ai.gemini_client import GeminiClient
from app.ai.schemas import CompatibilityAI
from app.prompts import render_prompt
from app.schemas.ai import CompatibilityRead
from app.models import ClothingItem


class OutfitCompatibilityService:
    def __init__(self, client: GeminiClient) -> None:
        self.client = client

    def analyze(self, items: list[ClothingItem], occasion: str | None = None) -> CompatibilityRead:
        outfit_json = json.dumps([compact_item(item) for item in items], separators=(",", ":"), ensure_ascii=False)
        prompt = render_prompt(
            "compatibility",
            outfit_json=outfit_json,
            occasion=occasion or "Not specified",
        )
        raw = self.client.generate_structured(prompt=prompt, schema=CompatibilityAI)
        score = max(0.0, min(10.0, float(raw.score)))
        improvements = [_clean(tip) for tip in raw.improvements]
        return CompatibilityRead(
            score=round(score, 1),
            verdict=_clean(raw.verdict) or "A considered combination.",
            colour_analysis=_clean(raw.colour_analysis),
            style_analysis=_clean(raw.style_analysis),
            improvements=[tip for tip in improvements if tip][:5],
        )


def _clean(value: str | None) -> str:
    return " ".join((value or "").split()).strip()
