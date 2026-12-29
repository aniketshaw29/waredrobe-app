from __future__ import annotations

from datetime import datetime, timezone

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import BadRequestError, NotFoundError
from app.models import ClothingItem
from app.repositories.category_repository import CategoryRepository
from app.repositories.clothing_repository import ClothingRepository
from app.schemas.clothing import ClothingCreate, ClothingUpdate, FilterOptions
from app.services.settings_service import SettingsService
from app.utils.files import delete_image, read_upload_bytes, save_image


class ClothingService:
    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.repo = ClothingRepository(db)
        self.categories = CategoryRepository(db)
        self.settings_service = SettingsService(db, settings)

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    def _resolve_taxonomy(self, category: str, subcategory: str | None) -> tuple[str, str | None]:
        top = self.categories.find_child(category, None)
        if not top:
            raise BadRequestError(
                f"Unknown category '{category}'. Create it in category settings first."
            )
        canonical_category = top.name
        if subcategory:
            sub = self.categories.find_child(subcategory, top.id)
            if not sub:
                raise BadRequestError(
                    f"'{subcategory}' is not a subcategory of '{canonical_category}'."
                )
            return canonical_category, sub.name
        return canonical_category, None

    def _max_dimension(self) -> int:
        value = self.settings_service.get_value("image_max_dimension", 1600)
        try:
            return max(0, int(value))  # type: ignore[arg-type]
        except (TypeError, ValueError):
            return 1600

    def get_or_404(self, item_id: int) -> ClothingItem:
        item = self.repo.get(item_id)
        if not item:
            raise NotFoundError("Clothing item not found.")
        return item

    # ------------------------------------------------------------------
    # Queries
    # ------------------------------------------------------------------
    def list(self, **filters) -> list[ClothingItem]:
        return self.repo.list(**filters)

    def filter_options(self) -> FilterOptions:
        tree = self.categories.list_tree()
        categories = [cat.name for cat in tree]
        subcategories = {cat.name: [child.name for child in cat.children] for cat in tree}
        repo = self.repo
        return FilterOptions(
            categories=categories,
            subcategories=subcategories,
            colours=repo.distinct_values(ClothingItem.primary_colour),
            styles=repo.distinct_values(ClothingItem.style),
            seasons=repo.distinct_values(ClothingItem.season),
            brands=repo.distinct_values(ClothingItem.brand),
        )

    # ------------------------------------------------------------------
    # Mutations
    # ------------------------------------------------------------------
    def create(self, payload: ClothingCreate, image: UploadFile) -> ClothingItem:
        category, subcategory = self._resolve_taxonomy(payload.category, payload.subcategory)

        upload_dir = self.settings.upload_path
        upload_dir.mkdir(parents=True, exist_ok=True)
        max_mb = int(self.settings_service.get_value("max_upload_mb", self.settings.max_upload_mb) or self.settings.max_upload_mb)
        data, ext = read_upload_bytes(image, max_mb)
        relative_path = save_image(data, ext, upload_dir, self._max_dimension())

        values = payload.model_dump(exclude={"category", "subcategory"})
        item = ClothingItem(**values, category=category, subcategory=subcategory, image_path=relative_path)
        try:
            return self.repo.add(item)
        except Exception:
            delete_image(relative_path, upload_dir)
            raise

    def update(self, item_id: int, payload: ClothingUpdate) -> ClothingItem:
        item = self.get_or_404(item_id)
        updates = payload.model_dump(exclude_unset=True)

        if "name" in updates and updates["name"] is None:
            raise BadRequestError("Name cannot be empty.")
        if "primary_colour" in updates and updates["primary_colour"] is None:
            raise BadRequestError("Primary colour cannot be empty.")
        if "category" in updates and updates["category"] is None:
            raise BadRequestError("Category cannot be empty.")
        if updates.get("is_favourite") is None:
            updates.pop("is_favourite", None)

        category_changed = "category" in updates and updates["category"] != item.category
        new_category = updates.get("category", item.category)
        if "subcategory" in updates:
            new_subcategory = updates["subcategory"]
        elif category_changed:
            new_subcategory = None
        else:
            new_subcategory = item.subcategory

        canonical_category, canonical_sub = self._resolve_taxonomy(str(new_category), new_subcategory)
        updates["category"] = canonical_category
        updates["subcategory"] = canonical_sub

        for field, value in updates.items():
            setattr(item, field, value)
        item.updated_at = datetime.now(timezone.utc)
        return self.repo.save(item)

    def replace_image(self, item_id: int, image: UploadFile) -> ClothingItem:
        item = self.get_or_404(item_id)
        upload_dir = self.settings.upload_path
        upload_dir.mkdir(parents=True, exist_ok=True)
        max_mb = int(self.settings_service.get_value("max_upload_mb", self.settings.max_upload_mb) or self.settings.max_upload_mb)
        data, ext = read_upload_bytes(image, max_mb)
        new_path = save_image(data, ext, upload_dir, self._max_dimension())
        old_path = item.image_path
        item.image_path = new_path
        item.updated_at = datetime.now(timezone.utc)
        saved = self.repo.save(item)
        delete_image(old_path, upload_dir)
        return saved

    def toggle_favourite(self, item_id: int) -> ClothingItem:
        item = self.get_or_404(item_id)
        item.is_favourite = not item.is_favourite
        item.updated_at = datetime.now(timezone.utc)
        return self.repo.save(item)

    def delete(self, item_id: int) -> None:
        item = self.get_or_404(item_id)
        old_path = item.image_path
        self.repo.delete(item)
        # Saved outfits that lost their last piece are removed too
        from app.repositories.outfit_repository import OutfitRepository

        OutfitRepository(self.db).delete_empty()
        delete_image(old_path, self.settings.upload_path)
