from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

OPTIONAL_TEXT_FIELDS = (
    "subcategory",
    "secondary_colour",
    "pattern",
    "style",
    "fabric",
    "fit",
    "sleeve_type",
    "season",
    "brand",
    "notes",
)


class ClothingBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    subcategory: str | None = Field(default=None, max_length=80)
    primary_colour: str = Field(min_length=1, max_length=60)
    secondary_colour: str | None = Field(default=None, max_length=60)
    pattern: str | None = Field(default=None, max_length=60)
    style: str | None = Field(default=None, max_length=60)
    fabric: str | None = Field(default=None, max_length=100)
    fit: str | None = Field(default=None, max_length=60)
    sleeve_type: str | None = Field(default=None, max_length=60)
    season: str | None = Field(default=None, max_length=60)
    brand: str | None = Field(default=None, max_length=100)
    purchase_price: float | None = Field(default=None, ge=0, le=1_000_000_000)
    purchase_date: date | None = None
    notes: str | None = Field(default=None, max_length=5000)
    is_favourite: bool = False

    @field_validator("name", "category", "primary_colour", mode="before")
    @classmethod
    def _strip_required(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator(*OPTIONAL_TEXT_FIELDS, mode="before")
    @classmethod
    def _clean_optional_text(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("purchase_price", "purchase_date", mode="before")
    @classmethod
    def _empty_to_none(cls, value: object) -> object:
        if isinstance(value, str) and value.strip() == "":
            return None
        return value


class ClothingCreate(ClothingBase):
    pass


class ClothingUpdate(BaseModel):
    """Partial update payload — only provided fields are applied."""

    name: str | None = Field(default=None, min_length=1, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    subcategory: str | None = Field(default=None, max_length=80)
    primary_colour: str | None = Field(default=None, min_length=1, max_length=60)
    secondary_colour: str | None = Field(default=None, max_length=60)
    pattern: str | None = Field(default=None, max_length=60)
    style: str | None = Field(default=None, max_length=60)
    fabric: str | None = Field(default=None, max_length=100)
    fit: str | None = Field(default=None, max_length=60)
    sleeve_type: str | None = Field(default=None, max_length=60)
    season: str | None = Field(default=None, max_length=60)
    brand: str | None = Field(default=None, max_length=100)
    purchase_price: float | None = Field(default=None, ge=0, le=1_000_000_000)
    purchase_date: date | None = None
    notes: str | None = Field(default=None, max_length=5000)
    is_favourite: bool | None = None

    @field_validator("name", "category", "primary_colour", mode="before")
    @classmethod
    def _strip_required(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("subcategory", "secondary_colour", "pattern", "style", "fabric", "fit", "sleeve_type", "season", "brand", "notes", mode="before")
    @classmethod
    def _clean_optional_text(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("purchase_price", "purchase_date", mode="before")
    @classmethod
    def _empty_to_none(cls, value: object) -> object:
        if isinstance(value, str) and value.strip() == "":
            return None
        return value


class ClothingRead(ClothingBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    image_path: str
    image_url: str
    created_at: datetime
    updated_at: datetime


class CategoryCount(BaseModel):
    category: str
    count: int


class FilterOptions(BaseModel):
    categories: list[str]
    subcategories: dict[str, list[str]]
    colours: list[str]
    styles: list[str]
    seasons: list[str]
    brands: list[str]


class WardrobeStats(BaseModel):
    total: int
    upper_wear: int
    bottom_wear: int
    footwear: int
    accessories: int
    favourites: int
    total_outfits: int
    favourite_outfit_count: int
    category_breakdown: list[CategoryCount]
    recently_added: list[ClothingRead]
    favourite_outfits: list[dict]
