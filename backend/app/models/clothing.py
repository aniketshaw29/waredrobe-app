from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, Index, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ClothingItem(Base):
    __tablename__ = "clothing_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    subcategory: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    primary_colour: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    secondary_colour: Mapped[str | None] = mapped_column(String(60), nullable=True)
    pattern: Mapped[str | None] = mapped_column(String(60), nullable=True)
    style: Mapped[str | None] = mapped_column(String(60), nullable=True, index=True)
    fabric: Mapped[str | None] = mapped_column(String(100), nullable=True)
    fit: Mapped[str | None] = mapped_column(String(60), nullable=True)
    sleeve_type: Mapped[str | None] = mapped_column(String(60), nullable=True)
    season: Mapped[str | None] = mapped_column(String(60), nullable=True, index=True)
    brand: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    purchase_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    purchase_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    image_path: Mapped[str] = mapped_column(String(500), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_favourite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    outfit_links: Mapped[list["OutfitItem"]] = relationship(  # noqa: F821
        "OutfitItem", back_populates="clothing_item", passive_deletes=True
    )

    __table_args__ = (
        Index("ix_clothing_category_subcategory", "category", "subcategory"),
    )

    @property
    def image_url(self) -> str:
        return f"/uploads/{self.image_path}"

    def __repr__(self) -> str:  # pragma: no cover
        return f"<ClothingItem id={self.id} name={self.name!r} category={self.category!r}>"
