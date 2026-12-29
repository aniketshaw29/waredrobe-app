from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError, NotFoundError
from app.models import Category, ClothingItem
from app.repositories.category_repository import CategoryRepository


class CategoryService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = CategoryRepository(db)

    def list_tree(self) -> list[Category]:
        return self.repo.list_tree()

    def create_category(self, name: str) -> Category:
        cleaned = name.strip()
        if not cleaned:
            raise BadRequestError("Category name cannot be empty.")
        if self.repo.find_child(cleaned, None):
            raise ConflictError(f"A category named '{cleaned}' already exists.")
        category = Category(
            name=cleaned,
            parent_id=None,
            is_custom=True,
            sort_order=self.repo.next_sort_order(None),
        )
        return self.repo.add(category)

    def create_subcategory(self, parent_id: int, name: str) -> Category:
        parent = self.repo.get(parent_id)
        if not parent:
            raise NotFoundError("Category not found.")
        if parent.parent_id is not None:
            raise BadRequestError("Subcategories can only be added under a main category.")
        cleaned = name.strip()
        if not cleaned:
            raise BadRequestError("Subcategory name cannot be empty.")
        if self.repo.find_child(cleaned, parent.id):
            raise ConflictError(f"'{cleaned}' already exists under '{parent.name}'.")
        sub = Category(
            name=cleaned,
            parent_id=parent.id,
            is_custom=True,
            sort_order=self.repo.next_sort_order(parent.id),
        )
        return self.repo.add(sub)

    def delete_category(self, category_id: int) -> None:
        category = self.repo.get(category_id)
        if not category:
            raise NotFoundError("Category not found.")
        if not category.is_custom:
            raise BadRequestError("Built-in categories cannot be deleted.")

        if category.parent_id is None:
            in_use = int(
                self.db.scalar(
                    select(func.count(ClothingItem.id)).where(ClothingItem.category == category.name)
                )
                or 0
            )
            label = "category"
        else:
            parent = self.repo.get(category.parent_id)
            in_use = int(
                self.db.scalar(
                    select(func.count(ClothingItem.id)).where(
                        ClothingItem.category == (parent.name if parent else ""),
                        ClothingItem.subcategory == category.name,
                    )
                )
                or 0
            )
            label = "subcategory"

        if in_use > 0:
            raise ConflictError(
                f"Cannot delete this {label}: it is still used by {in_use} clothing item(s)."
            )
        self.repo.delete(category)
