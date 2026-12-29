from __future__ import annotations

from pydantic import BaseModel

from app.schemas.clothing import ClothingRead
from app.schemas.outfit import OutfitRead


class CategoryCount(BaseModel):
    category: str
    count: int


class WardrobeStatsRead(BaseModel):
    total: int
    upper_wear: int
    bottom_wear: int
    footwear: int
    accessories: int
    favourites: int
    category_breakdown: list[CategoryCount]
    recently_added: list[ClothingRead]
    favourite_outfits: list[OutfitRead]
    total_outfits: int
    favourite_outfit_count: int
