from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.category import CategoryCreate, CategoryRead, SubcategoryCreate
from app.services.category_service import CategoryService

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryRead])
def list_categories(db: Session = Depends(get_db)) -> list[CategoryRead]:
    return CategoryService(db).list_tree()


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryCreate, db: Session = Depends(get_db)) -> CategoryRead:
    return CategoryService(db).create_category(payload.name)


@router.post("/{category_id}/subcategories", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_subcategory(
    category_id: int, payload: SubcategoryCreate, db: Session = Depends(get_db)
) -> CategoryRead:
    return CategoryService(db).create_subcategory(category_id, payload.name)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, db: Session = Depends(get_db)) -> None:
    CategoryService(db).delete_category(category_id)
