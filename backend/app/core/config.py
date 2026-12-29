"""Application configuration loaded from environment / .env files."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Runtime settings.

    Values are read from real environment variables first and then from
    `.env` files (project root and backend folder). Environment variables
    always take precedence over `.env`.
    """

    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = "Vestiaire API"
    version: str = "1.0.0"
    debug: bool = Field(default=False, validation_alias="DEBUG")

    database_url: str = Field(
        default=f"sqlite:///{BACKEND_DIR / 'wardrobe.db'}",
        validation_alias="DATABASE_URL",
    )
    upload_dir: Path = Field(default=BACKEND_DIR / "uploads", validation_alias="UPLOAD_DIR")
    max_upload_mb: int = Field(default=10, validation_alias="MAX_UPLOAD_MB")
    cors_origins: str = Field(
        default="http://localhost:5174,http://127.0.0.1:5174",
        validation_alias="CORS_ORIGINS",
    )

    gemini_api_key: str = Field(default="", validation_alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-2.5-flash", validation_alias="GEMINI_MODEL")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        path = self.upload_dir
        if not path.is_absolute():
            path = BACKEND_DIR / path
        return path

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()
