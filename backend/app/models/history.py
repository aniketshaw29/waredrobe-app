from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class RecommendationHistory(Base):
    __tablename__ = "outfit_recommendation_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    occasion: Mapped[str] = mapped_column(String(120), nullable=False)
    location: Mapped[str | None] = mapped_column(String(160), nullable=True)
    weather_context: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    group_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    user_preferences: Mapped[str | None] = mapped_column(Text, nullable=True)
    recommendation_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
