"""Saved outfit CRUD with role/category validation."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.constants import (
    OUTFIT_ROLES,
    ROLE_CATEGORY,
    SINGLE_ITEM_ROLES,
)
from app.core.exceptions import BadRequestError, NotFoundError
from app.models import ClothingItem, Outfit, OutfitItem
from app.repositories.clothing_repository import ClothingRepository
from app.repositories.outfit_repository import OutfitRepository
from app.schemas.outfit import OutfitCreate, OutfitItemInput, OutfitUpdate

ROLE_LABELS = {
    "upper": "upper wear",
    "bottom": "bottom wear",
    "footwear": "footwear",
    "accessory": "an accessory",
    "layering": "layering",
}
MAX_ACCESSORIES = 12
MAX_LAYERING = 3


class OutfitService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = OutfitRepository(db)
        self.clothing_repo = ClothingRepository(db)

    # ------------------------------------------------------------------
    # Validation
    # ------------------------------------------------------------------
    def _validate_items(self, items: list[OutfitItemInput]) -> list[tuple[ClothingItem, str]]:
        if not items:
            raise BadRequestError("Add at least one clothing item to the outfit.")

        seen: set[int] = set()
        for entry in items:
            if entry.role not in OUTFIT_ROLES:
                raise BadRequestError(f"Unknown outfit role '{entry.role}'.")
            if entry.clothing_item_id in seen:
                raise BadRequestError("Each clothing item can only appear once in an outfit.")
            seen.add(entry.clothing_item_id)

        single_counts: dict[str, int] = {}
        accessory_count = 0
        layering_count = 0
        for entry in items:
            if entry.role in SINGLE_ITEM_ROLES:
                single_counts[entry.role] = single_counts.get(entry.role, 0) + 1
            elif entry.role == "accessory":
                accessory_count += 1
            elif entry.role == "layering":
                layering_count += 1

        for role, count in single_counts.items():
            if count > 1:
                raise BadRequestError(f"An outfit can only have one {ROLE_LABELS[role]} item.")
        if accessory_count > MAX_ACCESSORIES:
            raise BadRequestError(f"An outfit can have at most {MAX_ACCESSORIES} accessories.")
        if layering_count > MAX_LAYERING:
            raise BadRequestError(f"An outfit can have at most {MAX_LAYERING} layering pieces.")

        found = {item.id: item for item in self.clothing_repo.get_many(list(seen))}
        missing = [item_id for item_id in seen if item_id not in found]
        if missing:
            raise BadRequestError(
                "Clothing item(s) not found: " + ", ".join(str(item_id) for item_id in sorted(missing)) + "."
            )

        resolved: list[tuple[ClothingItem, str]] = []
        for entry in items:
            item = found[entry.clothing_item_id]
            expected = ROLE_CATEGORY[entry.role]
            if item.category != expected:
                if entry.role == "layering":
                    raise BadRequestError(
                        f"'{item.name}' is {item.category}; layering pieces must come from Upper Wear."
                    )
                raise BadRequestError(
                    f"'{item.name}' is {item.category} and cannot be used as {ROLE_LABELS[entry.role]}."
                )
            resolved.append((item, entry.role))
        return resolved

    def _build_items(self, resolved: list[tuple[ClothingItem, str]]) -> list[OutfitItem]:
        return [
            OutfitItem(clothing_item_id=item.id, role=role, clothing_item=item)
            for item, role in resolved
        ]

    # ------------------------------------------------------------------
    # Queries
    # ------------------------------------------------------------------
    def get_or_404(self, outfit_id: int) -> Outfit:
        outfit = self.repo.get(outfit_id)
        if not outfit:
            raise NotFoundError("Outfit not found.")
        return outfit

    def list(
        self,
        *,
        favourite: bool | None = None,
        search: str | None = None,
        sort: str = "recent",
    ) -> list[Outfit]:
        return self.repo.list(favourite=favourite, search=search, sort=sort)

    # ------------------------------------------------------------------
    # Mutations
    # ------------------------------------------------------------------
    def create(self, payload: OutfitCreate) -> Outfit:
        resolved = self._validate_items(payload.items)
        outfit = Outfit(
            name=payload.name,
            description=payload.description,
            occasion=payload.occasion,
            tags=list(payload.tags or []),
            is_favourite=payload.is_favourite,
            source=payload.source,
        )
        outfit.items = self._build_items(resolved)
        return self.repo.add(outfit)

    def update(self, outfit_id: int, payload: OutfitUpdate) -> Outfit:
        outfit = self.get_or_404(outfit_id)
        updates = payload.model_dump(exclude_unset=True)

        if "name" in updates and not updates["name"]:
            raise BadRequestError("Outfit name cannot be empty.")
        if updates.get("is_favourite") is None:
            updates.pop("is_favourite", None)

        resolved: list[tuple[ClothingItem, str]] | None = None
        if "items" in updates:
            raw_items = payload.items or []
            resolved = self._validate_items(raw_items)
            updates.pop("items")

        for field, value in updates.items():
            setattr(outfit, field, value)

        if resolved is not None:
            outfit.items.clear()
            self.db.flush()
            outfit.items.extend(self._build_items(resolved))

        outfit.updated_at = datetime.now(timezone.utc)
        return self.repo.save(outfit)

    def toggle_favourite(self, outfit_id: int) -> Outfit:
        outfit = self.get_or_404(outfit_id)
        outfit.is_favourite = not outfit.is_favourite
        outfit.updated_at = datetime.now(timezone.utc)
        return self.repo.save(outfit)

    def delete(self, outfit_id: int) -> None:
        outfit = self.get_or_404(outfit_id)
        self.repo.delete(outfit)
