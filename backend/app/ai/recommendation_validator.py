"""Validate Gemini outfit recommendations against the real wardrobe database.

Any recommendation that references an unknown item id, misuses a role,
duplicates an item or is incomplete is rejected rather than shown to the user.
"""
from __future__ import annotations

import math

from app.ai.schemas import OutfitRecommendationAI, OutfitRecommendationBatchAI
from app.core.constants import LAYERING_SUBCATEGORIES, NON_LAYERING_UPPER, ROLE_CATEGORY
from app.models import ClothingItem
from app.schemas.clothing import ClothingRead
from app.schemas.recommendation import RecommendedOutfitRead


class InvalidRecommendation(Exception):
    """Raised internally when an AI outfit is not usable."""


def _clean(value: str | None, default: str = "") -> str:
    text = " ".join((value or "").split()).strip()
    return text or default


def _clamp_rating(value: float | None) -> float:
    try:
        rating = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0.0
    if math.isnan(rating) or math.isinf(rating):
        return 0.0
    return round(max(0.0, min(10.0, rating)), 1)


class _Validator:
    def __init__(self, wardrobe: dict[int, ClothingItem]) -> None:
        self.wardrobe = wardrobe
        self.used_ids: set[int] = set()

    def item(self, raw_id: int, role: str) -> ClothingItem | None:
        try:
            item_id = int(raw_id or 0)
        except (TypeError, ValueError) as exc:
            raise InvalidRecommendation(f"Invalid id for {role}") from exc
        if item_id <= 0:
            return None
        item = self.wardrobe.get(item_id)
        if item is None:
            raise InvalidRecommendation(f"Unknown {role} item id {item_id}")
        if item_id in self.used_ids:
            raise InvalidRecommendation(f"Duplicate item id {item_id}")
        self.used_ids.add(item_id)
        return item

    def check_category(self, item: ClothingItem, role: str) -> ClothingItem:
        expected = ROLE_CATEGORY[role]
        if item.category != expected:
            raise InvalidRecommendation(
                f"Item {item.id} is {item.category}, expected {expected} for {role}"
            )
        if role == "layering":
            sub = (item.subcategory or "").strip()
            if sub in NON_LAYERING_UPPER and sub not in LAYERING_SUBCATEGORIES:
                raise InvalidRecommendation(f"Item {item.id} ({sub}) is not a layering piece")
        return item

    def single(self, raw_id: int, role: str, *, required: bool) -> ClothingItem | None:
        item = self.item(raw_id, role)
        if item is None:
            if required:
                raise InvalidRecommendation(f"Missing {role} item")
            return None
        return self.check_category(item, role)

    def many(self, raw_ids: list[int], role: str, max_items: int) -> list[ClothingItem]:
        items: list[ClothingItem] = []
        for raw_id in (raw_ids or [])[: max_items + 3]:
            item = self.item(raw_id, role)
            if item is None:
                continue
            self.check_category(item, role)
            if len(items) < max_items:
                items.append(item)
        return items


def validate_single_outfit(
    raw: OutfitRecommendationAI, wardrobe: dict[int, ClothingItem], index: int
) -> RecommendedOutfitRead:
    validator = _Validator(wardrobe)
    upper = validator.single(raw.upper_item_id, "upper", required=True)
    bottom = validator.single(raw.bottom_item_id, "bottom", required=True)
    footwear = validator.single(raw.footwear_item_id, "footwear", required=True)
    accessories = validator.many(raw.accessory_item_ids, "accessory", max_items=4)
    layering = validator.many(raw.layering_item_ids, "layering", max_items=2)

    assert upper is not None and bottom is not None and footwear is not None  # required=True

    tips_raw = raw.styling_tips or []
    tips = [_clean(tip) for tip in tips_raw]
    tips = [tip for tip in tips if tip][:5]

    rating = _clamp_rating(raw.rating)
    if rating <= 0:
        rating = 5.0

    name = _clean(raw.name, default=f"Look {index + 1}")[:120]
    all_items = [upper, bottom, footwear, *accessories, *layering]

    return RecommendedOutfitRead(
        name=name,
        upper=ClothingRead.model_validate(upper),
        bottom=ClothingRead.model_validate(bottom),
        footwear=ClothingRead.model_validate(footwear),
        accessories=[ClothingRead.model_validate(item) for item in accessories],
        layering=[ClothingRead.model_validate(item) for item in layering],
        all_items=[ClothingRead.model_validate(item) for item in all_items],
        why_it_works=_clean(raw.why_it_works, "A balanced combination selected from your wardrobe."),
        colour_coordination=_clean(
            raw.colour_coordination, "The colours are chosen to complement each other."
        ),
        occasion_suitability=_clean(raw.occasion_suitability, "Selected to suit the occasion."),
        weather_suitability=_clean(raw.weather_suitability, "Suitable for the expected weather."),
        styling_tips=tips,
        rating=rating,
    )


def validate_recommendations(
    batch: OutfitRecommendationBatchAI,
    wardrobe: dict[int, ClothingItem],
    max_count: int,
) -> tuple[list[RecommendedOutfitRead], int]:
    """Return (valid unique outfits, number of rejected/duplicate suggestions)."""
    results: list[RecommendedOutfitRead] = []
    rejected = 0
    seen_signatures: set[frozenset[int]] = set()

    for index, raw in enumerate(batch.outfits or []):
        if len(results) >= max_count:
            break
        try:
            outfit = validate_single_outfit(raw, wardrobe, index)
        except InvalidRecommendation:
            rejected += 1
            continue
        signature = frozenset(item.id for item in outfit.all_items)
        if signature in seen_signatures:
            rejected += 1
            continue
        seen_signatures.add(signature)
        results.append(outfit)

    return results, rejected
