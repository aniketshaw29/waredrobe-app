from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.outfit import OutfitCreate, OutfitRead, OutfitUpdate
from app.services.outfit_service import OutfitService

router = APIRouter(prefix="/outfits", tags=["outfits"])


@router.get("", response_model=list[OutfitRead])
def list_outfits(
    favourite: bool = False,
    search: str | None = Query(default=None, max_length=120),
    sort: Literal["recent", "oldest", "name"] = "recent",
    db: Session = Depends(get_db),
) -> list[OutfitRead]:
    return OutfitService(db).list(
        favourite=True if favourite else None,
        search=search,
        sort=sort,
    )


@router.post("", response_model=OutfitRead, status_code=status.HTTP_201_CREATED)
def create_outfit(payload: OutfitCreate, db: Session = Depends(get_db)) -> OutfitRead:
    return OutfitService(db).create(payload)


@router.get("/{outfit_id}", response_model=OutfitRead)
def get_outfit(outfit_id: int, db: Session = Depends(get_db)) -> OutfitRead:
    return OutfitService(db).get_or_404(outfit_id)


@router.put("/{outfit_id}", response_model=OutfitRead)
def update_outfit(outfit_id: int, payload: OutfitUpdate, db: Session = Depends(get_db)) -> OutfitRead:
    return OutfitService(db).update(outfit_id, payload)


@router.patch("/{outfit_id}/favourite", response_model=OutfitRead)
def toggle_outfit_favourite(outfit_id: int, db: Session = Depends(get_db)) -> OutfitRead:
    return OutfitService(db).toggle_favourite(outfit_id)


@router.delete("/{outfit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_outfit(outfit_id: int, db: Session = Depends(get_db)) -> Response:
    OutfitService(db).delete(outfit_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
