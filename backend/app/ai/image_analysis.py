"""Clothing image analysis service (Gemini vision -> structured clothing attributes)."""
from __future__ import annotations

from app.ai.gemini_client import GeminiClient
from app.ai.schemas import ClothingAnalysisAI
from app.core.constants import COLOURS, FITS, PATTERNS, SLEEVE_TYPES, STYLES
from app.prompts import render_prompt
from app.schemas.ai import ClothingAnalysisRead


def _match(value: str | None, options: list[str]) -> str | None:
    if not value:
        return None
    cleaned = value.strip().lower()
    if not cleaned:
        return None
    for option in options:
        if option.lower() == cleaned:
            return option
    return None


def _clean_text(value: str | None, max_length: int) -> str | None:
    if not value:
        return None
    cleaned = " ".join(value.split()).strip()
    if not cleaned:
        return None
    return cleaned[:max_length]


class ImageAnalysisService:
    def __init__(self, client: GeminiClient) -> None:
        self.client = client

    def analyze(
        self,
        image_bytes: bytes,
        mime_type: str,
        taxonomy: dict[str, list[str]],
    ) -> ClothingAnalysisRead:
        prompt = render_prompt(
            "image_analysis",
            categories=", ".join(taxonomy.keys()),
            taxonomy="\n".join(
                f"  - {category}: {', '.join(subcategories)}" for category, subcategories in taxonomy.items()
            ),
            colours=", ".join(COLOURS),
            patterns=", ".join(PATTERNS),
            styles=", ".join(STYLES),
            fits=", ".join(FITS),
            sleeve_types=", ".join(SLEEVE_TYPES),
        )
        raw = self.client.generate_structured(
            prompt=prompt,
            schema=ClothingAnalysisAI,
            image=image_bytes,
            mime_type=mime_type,
        )
        return self.sanitize(raw, taxonomy)

    @staticmethod
    def sanitize(raw: ClothingAnalysisAI, taxonomy: dict[str, list[str]]) -> ClothingAnalysisRead:
        category = _match(raw.category, list(taxonomy.keys()))
        subcategory = None
        if category:
            subcategory = _match(raw.subcategory, taxonomy.get(category, []))

        fabric = _clean_text(raw.fabric, 100)
        if fabric and len(fabric.split()) > 4:
            # A fabric should be a short material phrase, not a sentence
            fabric = None

        return ClothingAnalysisRead(
            category=category,
            subcategory=subcategory,
            primary_colour=_match(raw.primary_colour, COLOURS),
            secondary_colour=_match(raw.secondary_colour, COLOURS),
            pattern=_match(raw.pattern, PATTERNS),
            style=_match(raw.style, STYLES),
            fabric=fabric,
            fit=_match(raw.fit, FITS),
            sleeve_type=_match(raw.sleeve_type, SLEEVE_TYPES),
            suggested_name=_clean_text(raw.suggested_name, 120),
            notes=_clean_text(raw.notes, 500),
        )
