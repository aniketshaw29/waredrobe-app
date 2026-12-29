from __future__ import annotations

from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import ClothingItem


class ClothingRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(
        self,
        *,
        search: str | None = None,
        category: str | None = None,
        subcategory: str | None = None,
        colour: str | None = None,
        style: str | None = None,
        season: str | None = None,
        brand: str | None = None,
        favourites: bool | None = None,
        sort: str = "recent",
    ) -> list[ClothingItem]:
        stmt = select(ClothingItem)

        if search:
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    ClothingItem.name.ilike(pattern),
                    ClothingItem.brand.ilike(pattern),
                    ClothingItem.notes.ilike(pattern),
                )
            )
        if category:
            stmt = stmt.where(ClothingItem.category == category)
        if subcategory:
            stmt = stmt.where(ClothingItem.subcategory == subcategory)
        if colour:
            stmt = stmt.where(
                or_(ClothingItem.primary_colour == colour, ClothingItem.secondary_colour == colour)
            )
        if style:
            stmt = stmt.where(ClothingItem.style == style)
        if season:
            stmt = stmt.where(ClothingItem.season == season)
        if brand:
            stmt = stmt.where(ClothingItem.brand == brand)
        if favourites is not None:
            stmt = stmt.where(ClothingItem.is_favourite.is_(favourites))

        if sort == "oldest":
            stmt = stmt.order_by(ClothingItem.created_at.asc(), ClothingItem.id.asc())
        elif sort == "name":
            stmt = stmt.order_by(func.lower(ClothingItem.name).asc(), ClothingItem.id.asc())
        elif sort == "category":
            stmt = stmt.order_by(
                ClothingItem.category.asc(),
                ClothingItem.subcategory.asc(),
                func.lower(ClothingItem.name).asc(),
            )
        else:
            stmt = stmt.order_by(ClothingItem.created_at.desc(), ClothingItem.id.desc())

        return list(self.db.scalars(stmt).all())

    def get(self, item_id: int) -> ClothingItem | None:
        return self.db.get(ClothingItem, item_id)

    def get_many(self, item_ids: list[int]) -> list[ClothingItem]:
        if not item_ids:
            return []
        return list(self.db.scalars(select(ClothingItem).where(ClothingItem.id.in_(item_ids))).all())

    def add(self, item: ClothingItem) -> ClothingItem:
        self.db.add(item)
        self.db.commit()
        self.db.refresh(item)
        return item

    def save(self, item: ClothingItem) -> ClothingItem:
        self.db.add(item)
        self.db.commit()
        self.db.refresh(item)
        return item

    def delete(self, item: ClothingItem) -> None:
        self.db.delete(item)
        self.db.commit()

    def recent(self, limit: int = 8) -> list[ClothingItem]:
        stmt = select(ClothingItem).order_by(ClothingItem.created_at.desc(), ClothingItem.id.desc()).limit(limit)
        return list(self.db.scalars(stmt).all())

    def count_all(self) -> int:
        return int(self.db.scalar(select(func.count(ClothingItem.id))) or 0)

    def count_by_category(self) -> dict[str, int]:
        rows = self.db.execute(
            select(ClothingItem.category, func.count(ClothingItem.id)).group_by(ClothingItem.category)
        ).all()
        return {str(category): int(count) for category, count in rows}

    def count_favourites(self) -> int:
        return int(self.db.scalar(select(func.count(ClothingItem.id)).where(ClothingItem.is_favourite.is_(True))) or 0)

    def distinct_values(self, column: Any) -> list[str]:
        rows = self.db.execute(
            select(column).where(column.is_not(None)).where(column != "").distinct().order_by(column.asc())
        ).all()
        return [str(value) for (value,) in rows if value is not None]
