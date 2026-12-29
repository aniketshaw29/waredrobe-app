from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_settings_dep
from app.core.config import Settings
from app.schemas.clothing import ClothingCreate, ClothingRead, ClothingUpdate, FilterOptions
from app.schemas.stats import WardrobeStatsRead
from app.services.clothing_service import ClothingService
from app.services.stats_service import StatsService

router = APIRouter(prefix="/clothing", tags=["clothing"])


@router.get("", response_model=list[ClothingRead])
def list_clothing(
    search: str | None = Query(default=None, max_length=120),
    category: str | None = None,
    subcategory: str | None = None,
    colour: str | None = None,
    style: str | None = None,
    season: str | None = None,
    brand: str | None = None,
    favourites: bool = False,
    sort: Literal["recent", "oldest", "name", "category"] = "recent",
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> list[ClothingRead]:
    service = ClothingService(db, settings)
    return service.list(
        search=search,
        category=category,
        subcategory=subcategory,
        colour=colour,
        style=style,
        season=season,
        brand=brand,
        favourites=True if favourites else None,
        sort=sort,
    )


@router.get("/filter-options", response_model=FilterOptions)
def filter_options(
    db: Session = Depends(get_db), settings: Settings = Depends(get_settings_dep)
) -> FilterOptions:
    return ClothingService(db, settings).filter_options()


@router.post("", response_model=ClothingRead, status_code=status.HTTP_201_CREATED)
def create_clothing(
    image: UploadFile = File(...),
    form: Annotated[ClothingCreate, Form()] = ...,  # type: ignore[assignment]
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> ClothingRead:
    return ClothingService(db, settings).create(form, image)


@router.get("/stats", response_model=WardrobeStatsRead)
def wardrobe_stats(db: Session = Depends(get_db)) -> WardrobeStatsRead:
    return StatsService(db).wardrobe_stats()


@router.get("/{item_id}", response_model=ClothingRead)
def get_clothing(
    item_id: int, db: Session = Depends(get_db), settings: Settings = Depends(get_settings_dep)
) -> ClothingRead:
    return ClothingService(db, settings).get_or_404(item_id)


@router.put("/{item_id}", response_model=ClothingRead)
def update_clothing(
    item_id: int,
    payload: ClothingUpdate,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> ClothingRead:
    return ClothingService(db, settings).update(item_id, payload)


@router.put("/{item_id}/image", response_model=ClothingRead)
def replace_clothing_image(
    item_id: int,
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> ClothingRead:
    return ClothingService(db, settings).replace_image(item_id, image)


@router.patch("/{item_id}/favourite", response_model=ClothingRead)
def toggle_clothing_favourite(
    item_id: int, db: Session = Depends(get_db), settings: Settings = Depends(get_settings_dep)
) -> ClothingRead:
    return ClothingService(db, settings).toggle_favourite(item_id)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_clothing(
    item_id: int, db: Session = Depends(get_db), settings: Settings = Depends(get_settings_dep)
) -> Response:
    ClothingService(db, settings).delete(item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
