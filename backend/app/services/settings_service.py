from __future__ import annotations

from app.core.config import Settings
from app.core.constants import DEFAULT_SETTINGS, GEMINI_MODELS
from app.repositories.setting_repository import SettingRepository
from app.schemas.settings import AppSettingsRead, SettingsUpdate


def mask_secret(secret: str) -> str:
    if not secret:
        return ""
    if len(secret) <= 4:
        return "••••"
    return f"••••••••{secret[-4:]}"


class SettingsService:
    def __init__(self, db, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.repo = SettingRepository(db)

    def get_effective(self) -> dict[str, object]:
        base: dict[str, object] = {
            **DEFAULT_SETTINGS,
            "default_gemini_model": self.settings.gemini_model,
            "max_upload_mb": self.settings.max_upload_mb,
        }
        stored = self.repo.all()
        merged = {**base, **{k: v for k, v in stored.items() if v is not None}}
        return merged

    def get_value(self, key: str, default: object = None) -> object:
        stored = self.repo.get(key)
        if stored is not None and stored != "":
            return stored
        effective = self.get_effective()
        value = effective.get(key, default)
        return value if value is not None else default

    def get_gemini_config(self) -> tuple[str, str]:
        stored_key = str(self.repo.get("gemini_api_key") or "").strip()
        env_key = (self.settings.gemini_api_key or "").strip()
        api_key = stored_key or env_key
        effective = self.get_effective()
        model = str(effective.get("default_gemini_model") or self.settings.gemini_model)
        return api_key, model

    def gemini_key_source(self) -> str:
        if str(self.repo.get("gemini_api_key") or "").strip():
            return "settings"
        if (self.settings.gemini_api_key or "").strip():
            return "env"
        return "none"

    def update(self, payload: SettingsUpdate) -> AppSettingsRead:
        updates = payload.model_dump(exclude_unset=True)
        clear_key = updates.pop("clear_gemini_api_key", False)
        api_key = updates.pop("gemini_api_key", None)

        if clear_key:
            self.repo.delete("gemini_api_key")
        elif api_key is not None:
            cleaned = api_key.strip()
            if cleaned:
                self.repo.set("gemini_api_key", cleaned)
            else:
                # Empty string provided without clear flag -> remove stored key
                self.repo.delete("gemini_api_key")

        if "default_location" in updates and updates["default_location"] is None:
            updates["default_location"] = ""
        for key, value in updates.items():
            if value is not None:
                self.repo.set(key, value)

        return self.get_public()

    def get_public(self) -> AppSettingsRead:
        effective = self.get_effective()
        api_key, model = self.get_gemini_config()
        source = self.gemini_key_source()
        data_dir = self.settings.database_url
        if data_dir.startswith("sqlite:///"):
            data_dir = data_dir.replace("sqlite:///", "", 1)
        return AppSettingsRead(
            default_location=str(effective.get("default_location") or ""),
            temperature_unit=str(effective.get("temperature_unit") or "celsius"),
            default_outfit_style=str(effective.get("default_outfit_style") or "Smart casual"),
            default_gemini_model=model,
            max_upload_mb=int(effective.get("max_upload_mb") or self.settings.max_upload_mb),
            image_max_dimension=int(effective.get("image_max_dimension") or 0),
            gemini_api_key_configured=bool(api_key),
            gemini_api_key_masked=mask_secret(api_key) if api_key else None,
            gemini_key_source=source,
            gemini_models=list(GEMINI_MODELS),
            app_version=self.settings.version,
            data_dir=data_dir,
            uploads_dir=str(self.settings.upload_path),
        )
