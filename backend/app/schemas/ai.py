from __future__ import annotations

from pydantic import BaseModel, Field


class ClothingAnalysisRead(BaseModel):
    category: str | None = None
    subcategory: str | None = None
    primary_colour: str | None = None
    secondary_colour: str | None = None
    pattern: str | None = None
    style: str | None = None
    fabric: str | None = None
    fit: str | None = None
    sleeve_type: str | None = None
    suggested_name: str | None = None
    notes: str | None = None


class AnalysisResponse(BaseModel):
    analysis: ClothingAnalysisRead
    message: str | None = None


class AIStatusRead(BaseModel):
    configured: bool
    model: str
    provider: str = "gemini"
    message: str | None = None


class CompatibilityRequest(BaseModel):
    item_ids: list[int] = Field(min_length=2)
    occasion: str | None = Field(default=None, max_length=120)


class CompatibilityRead(BaseModel):
    score: float
    verdict: str
    colour_analysis: str
    style_analysis: str
    improvements: list[str]


class StylingAdviceRequest(BaseModel):
    item_ids: list[int] = Field(min_length=1)
    occasion: str | None = Field(default=None, max_length=120)
    name: str | None = Field(default=None, max_length=160)


class StylingAdviceRead(BaseModel):
    advice: str
    tips: list[str]
