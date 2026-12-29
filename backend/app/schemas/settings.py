from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.core.constants import DRESS_PREFERENCES, GEMINI_MODELS


class SettingsUpdate(BaseModel):
    default_location: str | None = Field(default=None, max_length=120)
    temperature_unit: Literal["celsius", "fahrenheit"] | None = None
    default_outfit_style: str | None = None
    default_gemini_model: str | None = Field(default=None, max_length=80)
    max_upload_mb: int | None = Field(default=None, ge=1, le=50)
    image_max_dimension: int | None = Field(default=None, ge=0, le=8000)
    gemini_api_key: str | None = Field(default=None, max_length=200)
    clear_gemini_api_key: bool = False

    @field_validator("default_location", mode="before")
    @classmethod
    def _clean_location(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("gemini_api_key", mode="before")
    @classmethod
    def _clean_key(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("default_outfit_style")
    @classmethod
    def _validate_style(cls, value: str | None) -> str | None:
        if value is not None and value not in DRESS_PREFERENCES:
            raise ValueError(f"Style must be one of: {', '.join(DRESS_PREFERENCES)}")
        return value

    @field_validator("default_gemini_model")
    @classmethod
    def _validate_model(cls, value: str | None) -> str | None:
        if value is not None and value not in GEMINI_MODELS:
            raise ValueError(f"Model must be one of: {', '.join(GEMINI_MODELS)}")
        return value


class AppSettingsRead(BaseModel):
    default_location: str
    temperature_unit: str
    default_outfit_style: str
    default_gemini_model: str
    max_upload_mb: int
    image_max_dimension: int
    gemini_api_key_configured: bool
    gemini_api_key_masked: str | None
    gemini_key_source: str
    gemini_models: list[str]
    app_version: str
    data_dir: str
    uploads_dir: str
