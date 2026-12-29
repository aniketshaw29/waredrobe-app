"""Database creation and default data seeding."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import DEFAULT_CATEGORIES
from app.database.base import Base
from app.models import Category  # noqa: F401  (ensure models are registered)


def create_all(engine) -> None:
    Base.metadata.create_all(bind=engine)


def seed_categories(db: Session) -> None:
    """Insert the default category tree when the categories table is empty."""
    existing = db.scalar(select(Category.id).limit(1))
    if existing is not None:
        return

    for cat_index, (category_name, subcategories) in enumerate(DEFAULT_CATEGORIES.items()):
        parent = Category(name=category_name, is_custom=False, sort_order=cat_index)
        db.add(parent)
        db.flush()
        for sub_index, sub_name in enumerate(subcategories):
            db.add(
                Category(
                    name=sub_name,
                    parent_id=parent.id,
                    is_custom=False,
                    sort_order=sub_index,
                )
            )
    db.commit()
