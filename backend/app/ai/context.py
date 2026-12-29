"""Helpers for turning wardrobe items into compact, token-efficient context."""
from __future__ import annotations

import json
from typing import Any

from app.models import ClothingItem


def compact_item(item: ClothingItem, *, role: str | None = None) -> dict[str, Any]:
    """Return the minimum metadata Gemini needs to reason about an item."""
    data: dict[str, Any] = {
        "id": item.id,
        "name": item.name,
        "category": item.category,
        "subcategory": item.subcategory or "",
        "colour": item.primary_colour + (f" / {item.secondary_colour}" if item.secondary_colour else ""),
        "pattern": item.pattern or "",
        "style": item.style or "",
        "season": item.season or "",
        "fabric": item.fabric or "",
        "fit": item.fit or "",
    }
    if item.sleeve_type:
        data["sleeve"] = item.sleeve_type
    if item.is_favourite:
        data["favourite"] = True
    if role:
        data["role"] = role
    return data


def compact_items_json(items: list[ClothingItem]) -> str:
    return json.dumps([compact_item(item) for item in items], separators=(",", ":"), ensure_ascii=False)
