"""Shared pytest fixtures: isolated app, database, uploads and mocked AI."""
from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import Settings
from app.main import create_app


def make_image_bytes(color: tuple[int, int, int] = (40, 60, 120), size: tuple[int, int] = (64, 80)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def settings(tmp_path: Path) -> Settings:
    return Settings(
        DATABASE_URL=f"sqlite:///{tmp_path / 'test.db'}",
        UPLOAD_DIR=str(tmp_path / "uploads"),
        GEMINI_API_KEY="",
        MAX_UPLOAD_MB=5,
    )


@pytest.fixture()
def app(settings: Settings):
    return create_app(settings)


@pytest.fixture()
def client(app):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def png_bytes() -> bytes:
    return make_image_bytes()


@pytest.fixture()
def image_file(png_bytes: bytes):
    def _factory(name: str = "shirt.png", content: bytes | None = None, content_type: str = "image/png"):
        return ("image", (name, content if content is not None else png_bytes, content_type))

    return _factory


def clothing_form(**overrides) -> dict:
    """Default valid multipart form fields for creating a clothing item."""
    data = {
        "name": "Classic White Tee",
        "category": "Upper Wear",
        "subcategory": "T-Shirt",
        "primary_colour": "White",
        "secondary_colour": "",
        "pattern": "Solid",
        "style": "Casual",
        "fabric": "Cotton",
        "fit": "Regular",
        "sleeve_type": "Half Sleeve",
        "season": "All-season",
        "is_favourite": "false",
    }
    data.update(overrides)
    return {k: v for k, v in data.items() if v is not None}
