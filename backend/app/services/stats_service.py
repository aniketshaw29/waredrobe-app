"""Aggregated wardrobe statistics for the dashboard."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.constants import CATEGORY_NAMES
from app.repositories.clothing_repository import ClothingRepository
from app.repositories.outfit_repository import OutfitRepository
from app.schemas.stats import CategoryCount, WardrobeStatsRead


class StatsService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.clothing = ClothingRepository(db)
        self.outfits = OutfitRepository(db)

    def wardrobe_stats(self) -> WardrobeStatsRead:
        counts = self.clothing.count_by_category()

        # Built-in categories always appear (even at zero), custom ones follow when in use
        ordered_categories = list(CATEGORY_NAMES)
        for category in sorted(counts):
            if category not in ordered_categories:
                ordered_categories.append(category)
        breakdown = [
            CategoryCount(category=category, count=counts.get(category, 0))
            for category in ordered_categories
            if category in CATEGORY_NAMES or counts.get(category, 0) > 0
        ]

        return WardrobeStatsRead(
            total=self.clothing.count_all(),
            upper_wear=counts.get("Upper Wear", 0),
            bottom_wear=counts.get("Bottom Wear", 0),
            footwear=counts.get("Footwear", 0),
            accessories=counts.get("Accessories", 0),
            favourites=self.clothing.count_favourites(),
            category_breakdown=breakdown,
            recently_added=self.clothing.recent(limit=6),
            favourite_outfits=self.outfits.recent_favourites(limit=4),
            total_outfits=self.outfits.count_all(),
            favourite_outfit_count=self.outfits.count_favourites(),
        )
