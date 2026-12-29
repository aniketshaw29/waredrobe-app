from __future__ import annotations

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.ai.compatibility import OutfitCompatibilityService
from app.ai.gemini_client import GeminiClient
from app.ai.image_analysis import ImageAnalysisService
from app.ai.styling_advice import StylingAdviceService
from app.api.deps import get_db, get_gemini_client, get_settings_dep
from app.core.config import Settings
from app.core.exceptions import BadRequestError, NotFoundError
from app.models import ClothingItem
from app.repositories.category_repository import CategoryRepository
from app.repositories.clothing_repository import ClothingRepository
from app.schemas.ai import (
    AIStatusRead,
    AnalysisResponse,
    CompatibilityRead,
    CompatibilityRequest,
    StylingAdviceRead,
    StylingAdviceRequest,
)
from app.services.settings_service import SettingsService
from app.utils.files import read_upload_bytes

router = APIRouter(prefix="/ai", tags=["ai"])

_MIME_BY_EXT = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def _load_items(db: Session, item_ids: list[int]) -> list[ClothingItem]:
    unique_ids = list(dict.fromkeys(item_ids))
    found = {item.id: item for item in ClothingRepository(db).get_many(unique_ids)}
    missing = [item_id for item_id in unique_ids if item_id not in found]
    if missing:
        raise NotFoundError(f"Clothing item(s) not found: {', '.join(map(str, missing))}.")
    return [found[item_id] for item_id in unique_ids]


@router.get("/status", response_model=AIStatusRead)
def ai_status(
    db: Session = Depends(get_db), settings: Settings = Depends(get_settings_dep)
) -> AIStatusRead:
    api_key, model = SettingsService(db, settings).get_gemini_config()
    configured = bool(api_key)
    return AIStatusRead(
        configured=configured,
        model=model,
        provider="gemini",
        message=None if configured else "No Gemini API key configured. Add one in Settings to enable AI features.",
    )


@router.post("/analyze-clothing", response_model=AnalysisResponse)
def analyze_clothing(
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
    client: GeminiClient = Depends(get_gemini_client),
) -> AnalysisResponse:
    max_mb = int(SettingsService(db, settings).get_value("max_upload_mb", settings.max_upload_mb) or settings.max_upload_mb)
    data, ext = read_upload_bytes(image, max_mb)
    mime_type = _MIME_BY_EXT.get(ext)
    if not mime_type:
        raise BadRequestError("Unsupported image format.")

    tree = CategoryRepository(db).list_tree()
    taxonomy = {category.name: [child.name for child in category.children] for category in tree}
    if not taxonomy:
        raise BadRequestError("No categories are configured.")

    analysis = ImageAnalysisService(client).analyze(data, mime_type, taxonomy)
    return AnalysisResponse(analysis=analysis)


@router.post("/compatibility", response_model=CompatibilityRead)
def analyze_compatibility(
    payload: CompatibilityRequest,
    db: Session = Depends(get_db),
    client: GeminiClient = Depends(get_gemini_client),
) -> CompatibilityRead:
    items = _load_items(db, payload.item_ids)
    return OutfitCompatibilityService(client).analyze(items, payload.occasion)


@router.post("/styling-advice", response_model=StylingAdviceRead)
def styling_advice(
    payload: StylingAdviceRequest,
    db: Session = Depends(get_db),
    client: GeminiClient = Depends(get_gemini_client),
) -> StylingAdviceRead:
    items = _load_items(db, payload.item_ids)
    return StylingAdviceService(client).advise(items, payload.occasion, payload.name)
