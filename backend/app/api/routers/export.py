"""Local data export: SQLite backup download and wardrobe JSON / CSV exports."""
from __future__ import annotations

import csv
import io
import json
import os
import sqlite3
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_settings_dep
from app.core.config import Settings
from app.core.exceptions import BadRequestError
from app.repositories.category_repository import CategoryRepository
from app.repositories.clothing_repository import ClothingRepository
from app.repositories.outfit_repository import OutfitRepository
from app.schemas.category import CategoryRead
from app.schemas.clothing import ClothingRead
from app.schemas.outfit import OutfitRead

router = APIRouter(prefix="/export", tags=["export"])

CSV_COLUMNS = [
    "id",
    "name",
    "category",
    "subcategory",
    "primary_colour",
    "secondary_colour",
    "pattern",
    "style",
    "fabric",
    "fit",
    "sleeve_type",
    "season",
    "brand",
    "purchase_price",
    "purchase_date",
    "notes",
    "is_favourite",
    "image_path",
    "image_url",
    "created_at",
    "updated_at",
]


def _sqlite_path(settings: Settings) -> Path:
    url = settings.database_url
    if not url.startswith("sqlite"):
        raise BadRequestError("Database backup download is only available for SQLite databases.")
    raw = url.split("///", 1)[1] if "///" in url else url.split("//", 1)[-1]
    raw = raw.split("?", 1)[0]
    if not raw or raw == ":memory:":
        raise BadRequestError("The in-memory database cannot be backed up.")
    return Path(raw).expanduser().resolve()


def _timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")


@router.get("/backup")
def download_backup(
    background_tasks: BackgroundTasks,
    settings: Settings = Depends(get_settings_dep),
) -> FileResponse:
    """Consistent snapshot of the SQLite database using SQLite's online backup API."""
    source_path = _sqlite_path(settings)
    if not source_path.is_file():
        raise BadRequestError("The database file does not exist yet.")

    fd, tmp_name = tempfile.mkstemp(prefix="vestiaire-backup-", suffix=".db")
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        source = sqlite3.connect(str(source_path))
        dest = sqlite3.connect(str(tmp_path))
        try:
            with dest:
                source.backup(dest)
        finally:
            dest.close()
            source.close()
    except sqlite3.Error as exc:
        tmp_path.unlink(missing_ok=True)
        raise BadRequestError(f"Could not create the database backup: {exc}") from exc

    background_tasks.add_task(tmp_path.unlink, True)  # missing_ok
    return FileResponse(
        path=tmp_path,
        media_type="application/octet-stream",
        filename=f"vestiaire-backup-{_timestamp()}.db",
    )


@router.get("/wardrobe")
def export_wardrobe(
    format: Literal["json", "csv"] = Query(default="json"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings_dep),
) -> Response:
    items = sorted(ClothingRepository(db).list(sort="oldest"), key=lambda item: item.id)
    stamp = _timestamp()

    if format == "json":
        outfits = OutfitRepository(db).list(sort="oldest")
        trees = CategoryRepository(db).list_tree()
        payload = {
            "app": settings.app_name,
            "version": settings.version,
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "categories": [
                CategoryRead.model_validate(cat).model_dump(mode="json") for cat in trees
            ],
            "clothing_items": [ClothingRead.model_validate(item).model_dump(mode="json") for item in items],
            "outfits": [OutfitRead.model_validate(outfit).model_dump(mode="json") for outfit in outfits],
        }
        body = json.dumps(payload, indent=2, ensure_ascii=False)
        return Response(
            content=body,
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="vestiaire-wardrobe-{stamp}.json"'},
        )

    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=CSV_COLUMNS, extrasaction="ignore")
    writer.writeheader()
    for item in items:
        data = ClothingRead.model_validate(item).model_dump(mode="json")
        row = {column: data.get(column) for column in CSV_COLUMNS}
        row["purchase_price"] = "" if data.get("purchase_price") is None else data["purchase_price"]
        row["is_favourite"] = "true" if data.get("is_favourite") else "false"
        for key in ("subcategory", "secondary_colour", "pattern", "style", "fabric", "fit", "sleeve_type", "season", "brand", "purchase_date", "notes"):
            if row.get(key) is None:
                row[key] = ""
        writer.writerow(row)
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="vestiaire-wardrobe-{stamp}.csv"'},
    )
