from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.ai.gemini_client import GeminiClient
from app.api.deps import get_db, get_gemini_client, get_settings_dep
from app.core.config import Settings
from app.schemas.recommendation import (
    RecommendationHistoryRead,
    RecommendationRequest,
    RecommendationResponse,
)
from app.services.recommendation_service import RecommendationService

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


@router.post("", response_model=RecommendationResponse)
def generate_recommendations(
    payload: RecommendationRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
    client: GeminiClient = Depends(get_gemini_client),
) -> RecommendationResponse:
    return RecommendationService(db, settings, client).recommend(payload)


@router.get("/history", response_model=list[RecommendationHistoryRead])
def list_recommendation_history(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> list[RecommendationHistoryRead]:
    # History does not need Gemini; pass a placeholder client object (never invoked)
    return RecommendationService(db, settings, client=None).list_history(limit)  # type: ignore[arg-type]


@router.get("/history/{history_id}", response_model=RecommendationHistoryRead)
def get_recommendation_history(
    history_id: int,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> RecommendationHistoryRead:
    return RecommendationService(db, settings, client=None).get_history(history_id)  # type: ignore[arg-type]
