"""Styling advice service."""
from __future__ import annotations

import json

from app.ai.context import compact_item
from app.ai.gemini_client import GeminiClient
from app.ai.schemas import StylingAdviceAI
from app.models import ClothingItem
from app.prompts import render_prompt
from app.schemas.ai import StylingAdviceRead


class StylingAdviceService:
    def __init__(self, client: GeminiClient) -> None:
        self.client = client

    def advise(
        self,
        items: list[ClothingItem],
        occasion: str | None = None,
        name: str | None = None,
    ) -> StylingAdviceRead:
        outfit_json = json.dumps([compact_item(item) for item in items], separators=(",", ":"), ensure_ascii=False)
        prompt = render_prompt(
            "styling_advice",
            outfit_json=outfit_json,
            occasion=occasion or "Everyday",
            outfit_name=name or "Unnamed outfit",
        )
        raw = self.client.generate_structured(prompt=prompt, schema=StylingAdviceAI)
        tips = [" ".join(tip.split()).strip() for tip in raw.tips]
        return StylingAdviceRead(
            advice=" ".join(raw.advice.split()).strip() or "Wear it with confidence.",
            tips=[tip for tip in tips if tip][:6],
        )
