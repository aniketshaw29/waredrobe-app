from __future__ import annotations

from typing import Generator

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.ai.gemini_client import GeminiClient
from app.core.config import Settings
from app.core.exceptions import AINotConfiguredError
from app.services.settings_service import SettingsService


def get_db(request: Request) -> Generator[Session, None, None]:
    SessionLocal = request.app.state.sessionmaker
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_settings_dep(request: Request) -> Settings:
    return request.app.state.settings


def get_gemini_client(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> GeminiClient:
    api_key, model = SettingsService(db, settings).get_gemini_config()
    if not api_key:
        raise AINotConfiguredError(
            "Gemini API key is not configured. Add one in Settings to enable AI features."
        )
    return GeminiClient(api_key=api_key, model=model)
