"""Pydantic schemas for Gemini structured JSON output.

Fields use plain strings/ints with empty-string/zero sentinels instead of
nullable types so that they map cleanly onto Gemini's structured output schema.
"""
from __future__ import annotations

from pydantic import BaseModel, Field


class ClothingAnalysisAI(BaseModel):
    category: str = Field(default="", description="Main category or empty string if unsure")
    subcategory: str = Field(default="", description="Subcategory or empty string if unsure")
    primary_colour: str = Field(default="", description="Primary colour or empty string")
    secondary_colour: str = Field(default="", description="Clearly distinct secondary colour or empty string")
    pattern: str = Field(default="", description="Pattern or empty string")
    style: str = Field(default="", description="Style or empty string")
    fabric: str = Field(default="", description="Fabric only if visually identifiable, else empty string")
    fit: str = Field(default="", description="Fit only if visually identifiable, else empty string")
    sleeve_type: str = Field(default="", description="Sleeve type if visible and identifiable, else empty string")
    suggested_name: str = Field(default="", description="Short descriptive name for the item")
    notes: str = Field(default="", description="One short sentence of visible details or empty string")


class CompatibilityAI(BaseModel):
    score: float = Field(default=0, description="Compatibility score from 0 to 10")
    verdict: str = Field(default="", description="One-sentence verdict")
    colour_analysis: str = Field(default="", description="Colour coordination analysis")
    style_analysis: str = Field(default="", description="Style and occasion consistency analysis")
    improvements: list[str] = Field(default_factory=list, description="Actionable improvement tips")


class StylingAdviceAI(BaseModel):
    advice: str = Field(default="", description="Short styling advice paragraph")
    tips: list[str] = Field(default_factory=list, description="Practical styling tips")


class OutfitRecommendationAI(BaseModel):
    name: str = Field(default="", description="Short evocative outfit name")
    upper_item_id: int = Field(default=0, description="ID of upper wear item, or 0 if none")
    bottom_item_id: int = Field(default=0, description="ID of bottom wear item, or 0 if none")
    footwear_item_id: int = Field(default=0, description="ID of footwear item, or 0 if none")
    accessory_item_ids: list[int] = Field(default_factory=list, description="IDs of accessory items")
    layering_item_ids: list[int] = Field(default_factory=list, description="IDs of optional layering items")
    why_it_works: str = Field(default="", description="Why these items work together")
    colour_coordination: str = Field(default="", description="Colour coordination explanation")
    occasion_suitability: str = Field(default="", description="Why it suits the occasion and group")
    weather_suitability: str = Field(default="", description="Why it suits the weather")
    styling_tips: list[str] = Field(default_factory=list, description="Styling suggestions")
    rating: float = Field(default=0, description="Overall outfit rating out of 10")


class OutfitRecommendationBatchAI(BaseModel):
    outfits: list[OutfitRecommendationAI] = Field(default_factory=list)
