from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Category


class CategoryRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_tree(self) -> list[Category]:
        stmt = (
            select(Category)
            .where(Category.parent_id.is_(None))
            .options(selectinload(Category.children))
            .order_by(Category.sort_order, Category.id)
        )
        return list(self.db.scalars(stmt).all())

    def get(self, category_id: int) -> Category | None:
        return self.db.get(Category, category_id)

    def find_child(self, name: str, parent_id: int | None) -> Category | None:
        stmt = select(Category).where(func.lower(Category.name) == name.strip().lower())
        if parent_id is None:
            stmt = stmt.where(Category.parent_id.is_(None))
        else:
            stmt = stmt.where(Category.parent_id == parent_id)
        return self.db.scalars(stmt).first()

    def next_sort_order(self, parent_id: int | None) -> int:
        stmt = select(func.coalesce(func.max(Category.sort_order), -1)).where(
            Category.parent_id.is_(None) if parent_id is None else Category.parent_id == parent_id
        )
        return int(self.db.scalar(stmt) or -1) + 1

    def add(self, category: Category) -> Category:
        self.db.add(category)
        self.db.commit()
        self.db.refresh(category)
        return category

    def delete(self, category: Category) -> None:
        self.db.delete(category)
        self.db.commit()
