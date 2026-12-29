from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_settings_dep
from app.core.config import Settings
from app.schemas.settings import AppSettingsRead, SettingsUpdate
from app.services.settings_service import SettingsService

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=AppSettingsRead)
def get_settings(
    db: Session = Depends(get_db), settings: Settings = Depends(get_settings_dep)
) -> AppSettingsRead:
    return SettingsService(db, settings).get_public()


@router.put("", response_model=AppSettingsRead)
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> AppSettingsRead:
    return SettingsService(db, settings).update(payload)
