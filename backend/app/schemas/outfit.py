from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.clothing import ClothingRead

OutfitRoleLiteral = Literal["upper", "bottom", "footwear", "accessory", "layering"]


def _clean_optional(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


def _clean_tags(value: object) -> object:
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValueError("Tags must be a list of strings.")
    cleaned: list[str] = []
    for raw in value:
        if not isinstance(raw, str):
            raise ValueError("Tags must be strings.")
        tag = " ".join(raw.split()).strip()
        if tag and tag.lower() not in {existing.lower() for existing in cleaned}:
            cleaned.append(tag[:30])
    if len(cleaned) > 12:
        raise ValueError("An outfit can have at most 12 tags.")
    return cleaned


class OutfitItemInput(BaseModel):
    clothing_item_id: int = Field(gt=0)
    role: OutfitRoleLiteral


class OutfitCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=160)]
    description: Annotated[str | None, Field(default=None, max_length=2000)] = None
    occasion: Annotated[str | None, Field(default=None, max_length=100)] = None
    tags: list[str] = Field(default_factory=list)
    is_favourite: bool = False
    source: Literal["manual", "ai"] = "manual"
    items: list[OutfitItemInput] = Field(min_length=1, max_length=25)

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = " ".join(value.split()).strip()
            return cleaned
        return value

    @field_validator("description", "occasion", mode="before")
    @classmethod
    def _clean_text(cls, value: object) -> object:
        return _clean_optional(value)

    @field_validator("tags", mode="before")
    @classmethod
    def _clean_tags_validator(cls, value: object) -> object:
        return _clean_tags(value)


class OutfitUpdate(BaseModel):
    name: Annotated[str | None, Field(default=None, min_length=1, max_length=160)] = None
    description: Annotated[str | None, Field(default=None, max_length=2000)] = None
    occasion: Annotated[str | None, Field(default=None, max_length=100)] = None
    tags: list[str] | None = None
    is_favourite: bool | None = None
    items: list[OutfitItemInput] | None = Field(default=None, min_length=1, max_length=25)

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, value: object) -> object:
        if isinstance(value, str):
            return " ".join(value.split()).strip()
        return value

    @field_validator("description", "occasion", mode="before")
    @classmethod
    def _clean_text(cls, value: object) -> object:
        return _clean_optional(value)

    @field_validator("tags", mode="before")
    @classmethod
    def _clean_tags_validator(cls, value: object) -> object:
        if value is None:
            return None
        return _clean_tags(value)


class OutfitItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    clothing_item_id: int
    role: str
    clothing_item: ClothingRead


class OutfitRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    occasion: str | None
    source: str
    tags: list[str]
    is_favourite: bool
    created_at: datetime
    updated_at: datetime
    items: list[OutfitItemRead]
