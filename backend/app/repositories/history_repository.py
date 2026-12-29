from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import RecommendationHistory


class HistoryRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def add(self, entry: RecommendationHistory) -> RecommendationHistory:
        self.db.add(entry)
        self.db.commit()
        self.db.refresh(entry)
        return entry

    def get(self, history_id: int) -> RecommendationHistory | None:
        return self.db.get(RecommendationHistory, history_id)

    def list_recent(self, limit: int = 20) -> list[RecommendationHistory]:
        stmt = (
            select(RecommendationHistory)
            .order_by(RecommendationHistory.created_at.desc(), RecommendationHistory.id.desc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).all())

    def delete(self, entry: RecommendationHistory) -> None:
        self.db.delete(entry)
        self.db.commit()
