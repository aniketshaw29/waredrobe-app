from __future__ import annotations

from sqlalchemy import delete, exists, func, or_, select
from sqlalchemy.orm import Session

from app.models import Outfit, OutfitItem


class OutfitRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(
        self,
        *,
        favourite: bool | None = None,
        search: str | None = None,
        sort: str = "recent",
    ) -> list[Outfit]:
        stmt = select(Outfit)
        if favourite is not None:
            stmt = stmt.where(Outfit.is_favourite.is_(favourite))
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    Outfit.name.ilike(pattern),
                    Outfit.description.ilike(pattern),
                    Outfit.occasion.ilike(pattern),
                )
            )
        if sort == "oldest":
            stmt = stmt.order_by(Outfit.created_at.asc(), Outfit.id.asc())
        elif sort == "name":
            stmt = stmt.order_by(func.lower(Outfit.name).asc(), Outfit.id.asc())
        else:
            stmt = stmt.order_by(Outfit.created_at.desc(), Outfit.id.desc())
        return list(self.db.scalars(stmt).unique().all())

    def get(self, outfit_id: int) -> Outfit | None:
        return self.db.get(Outfit, outfit_id)

    def add(self, outfit: Outfit) -> Outfit:
        self.db.add(outfit)
        self.db.commit()
        self.db.refresh(outfit)
        return outfit

    def save(self, outfit: Outfit) -> Outfit:
        self.db.add(outfit)
        self.db.commit()
        self.db.refresh(outfit)
        return outfit

    def delete(self, outfit: Outfit) -> None:
        self.db.delete(outfit)
        self.db.commit()

    def delete_empty(self) -> int:
        """Remove outfits that no longer contain any items (e.g. all pieces deleted)."""
        has_items = exists(select(OutfitItem.id).where(OutfitItem.outfit_id == Outfit.id))
        empty_ids = list(self.db.scalars(select(Outfit.id).where(~has_items)).all())
        if empty_ids:
            self.db.execute(delete(Outfit).where(Outfit.id.in_(empty_ids)))
            self.db.commit()
        return len(empty_ids)

    def recent_favourites(self, limit: int = 4) -> list[Outfit]:
        stmt = (
            select(Outfit)
            .where(Outfit.is_favourite.is_(True))
            .order_by(Outfit.updated_at.desc(), Outfit.id.desc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).unique().all())

    def count_all(self) -> int:
        return int(self.db.scalar(select(func.count(Outfit.id))) or 0)

    def count_favourites(self) -> int:
        return int(
            self.db.scalar(select(func.count(Outfit.id)).where(Outfit.is_favourite.is_(True))) or 0
        )
