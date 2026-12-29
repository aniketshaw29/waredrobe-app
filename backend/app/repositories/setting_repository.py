from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import AppSetting


class SettingRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def all(self) -> dict[str, object]:
        rows = self.db.query(AppSetting).all()
        return {row.key: row.value for row in rows}

    def get(self, key: str) -> object | None:
        row = self.db.get(AppSetting, key)
        return row.value if row else None

    def set(self, key: str, value: object) -> None:
        row = self.db.get(AppSetting, key)
        if row is None:
            row = AppSetting(key=key, value=value)
            self.db.add(row)
        else:
            row.value = value
        self.db.commit()

    def delete(self, key: str) -> None:
        row = self.db.get(AppSetting, key)
        if row is not None:
            self.db.delete(row)
            self.db.commit()
