"""Image upload validation and local file storage helpers."""
from __future__ import annotations

import io
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.constants import ALLOWED_IMAGE_TYPES
from app.core.exceptions import BadRequestError

MAX_IMAGE_PIXELS = 40_000_000  # guard against decompression bombs


def read_upload_bytes(file: UploadFile, max_mb: int) -> tuple[bytes, str]:
    """Validate content type/size and verify the file is a real image.

    Returns (bytes, file_extension).
    """
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        allowed = ", ".join(sorted({"JPEG", "PNG", "WebP"}))
        raise BadRequestError(f"Unsupported image type '{content_type or 'unknown'}'. Allowed: {allowed}.")

    max_bytes = max(1, max_mb) * 1024 * 1024
    data = file.file.read(max_bytes + 1)
    if not data:
        raise BadRequestError("The uploaded image is empty.")
    if len(data) > max_bytes:
        raise BadRequestError(f"Image is too large. Maximum allowed size is {max_mb} MB.")

    try:
        Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
        with Image.open(io.BytesIO(data)) as probe:
            probe.verify()
        with Image.open(io.BytesIO(data)) as probe:
            width, height = probe.size
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise BadRequestError("The uploaded file is not a valid image.") from exc

    if width < 10 or height < 10:
        raise BadRequestError("Image dimensions are too small (minimum 10×10 pixels).")

    return data, ALLOWED_IMAGE_TYPES[content_type]


def _prepare_image(data: bytes, max_dimension: int | None) -> tuple[io.BytesIO, str]:
    """Optionally resize and re-encode the image. Returns (buffer, format)."""
    with Image.open(io.BytesIO(data)) as img:
        img = ImageOps.exif_transpose(img)
        fmt = (img.format or "JPEG").upper()
        if fmt not in {"JPEG", "PNG", "WEBP"}:
            fmt = "JPEG"

        if max_dimension and max_dimension > 0 and max(img.size) > max_dimension:
            img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)

        out = io.BytesIO()
        if fmt == "JPEG":
            if img.mode not in ("RGB", "L"):
                rgb_img = Image.new("RGB", img.size, (255, 255, 255))
                if img.mode in ("RGBA", "LA", "P"):
                    rgba = img.convert("RGBA")
                    rgb_img.paste(rgba, mask=rgba.split()[-1])
                    img = rgb_img
                else:
                    img = img.convert("RGB")
            img.save(out, format="JPEG", quality=88, optimize=True, progressive=True)
        elif fmt == "PNG":
            img.save(out, format="PNG", optimize=True)
        else:
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            img.save(out, format="WEBP", quality=88, method=4)
        out.seek(0)
        return out, fmt


def save_image(data: bytes, ext: str, upload_dir: Path, max_dimension: int | None = None) -> str:
    """Persist an image into uploads/YYYY/MM/<uuid>.<ext> and return its relative path."""
    try:
        buffer, fmt = _prepare_image(data, max_dimension)
    except (UnidentifiedImageError, OSError) as exc:
        raise BadRequestError("Could not process the image file.") from exc

    final_ext = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}[fmt]
    now = datetime.now()
    relative_dir = Path(f"{now.year:04d}") / f"{now.month:02d}"
    target_dir = upload_dir / relative_dir
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{final_ext}"
    target = target_dir / filename
    target.write_bytes(buffer.getvalue())
    return (relative_dir / filename).as_posix()


def delete_image(relative_path: str | None, upload_dir: Path) -> None:
    """Safely remove an image inside the uploads directory."""
    if not relative_path:
        return
    try:
        root = upload_dir.resolve()
        target = (upload_dir / relative_path).resolve()
        target.relative_to(root)  # raises ValueError when escaping the uploads dir
        if target.is_file():
            target.unlink()
    except (ValueError, OSError):
        return


def file_exists(relative_path: str | None, upload_dir: Path) -> bool:
    if not relative_path:
        return False
    try:
        target = (upload_dir / relative_path).resolve()
        target.relative_to(upload_dir.resolve())
        return target.is_file()
    except (ValueError, OSError):
        return False
