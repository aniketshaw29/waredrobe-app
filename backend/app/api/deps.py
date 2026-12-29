from __future__ import annotations

from typing import Generator

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.config import Settings


def get_db(request: Request) -> Generator[Session, None, None]:
    SessionLocal = request.app.state.sessionmaker
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_settings_dep(request: Request) -> Settings:
    return request.app.state.settings
