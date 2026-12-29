"""Thin, resilient wrapper around the official Google GenAI SDK."""
from __future__ import annotations

import json
import logging
import re
import time
from typing import Any, Callable, TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, ValidationError

from app.core.exceptions import AIProviderError, AIRateLimitError

logger = logging.getLogger("vestiaire.ai")

SchemaT = TypeVar("SchemaT", bound=BaseModel)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
_RETRYABLE_STATUS = {429, 500, 502, 503, 504}
_AUTH_STATUS = {401, 403}


def _strip_code_fence(text: str) -> str:
    cleaned = text.strip()
    cleaned = _CODE_FENCE_RE.sub("", cleaned).strip()
    return cleaned


class GeminiClient:
    """Generates structured JSON from Gemini with schema validation and retries."""

    def __init__(
        self,
        api_key: str,
        model: str,
        *,
        sdk_client: Any | None = None,
        max_retries: int = 2,
        backoff_seconds: float = 1.0,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.max_retries = max(0, max_retries)
        self.backoff_seconds = backoff_seconds
        self._sleep = sleep
        self._sdk = sdk_client if sdk_client is not None else genai.Client(api_key=api_key)

    def generate_structured(
        self,
        *,
        prompt: str,
        schema: type[SchemaT],
        image: bytes | None = None,
        mime_type: str | None = None,
    ) -> SchemaT:
        contents: list[Any] = [prompt]
        if image is not None:
            contents.append(types.Part.from_bytes(data=image, mime_type=mime_type or "image/jpeg"))

        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
            temperature=0.4,
        )

        last_error: AIProviderError | None = None

        for attempt in range(self.max_retries + 1):
            try:
                response = self._sdk.models.generate_content(
                    model=self.model,
                    contents=contents,
                    config=config,
                )
            except genai_errors.APIError as exc:
                status = _extract_status(exc)
                logger.warning("Gemini API error (status=%s, attempt=%s): %s", status, attempt + 1, exc)
                if status in _AUTH_STATUS:
                    raise AIProviderError(
                        "Gemini rejected the API key. Please check your key in Settings."
                    ) from exc
                if status == 400:
                    raise AIProviderError(
                        "Gemini could not process this request. Try a different image or shorter instructions."
                    ) from exc
                if status in _RETRYABLE_STATUS:
                    if status == 429:
                        last_error = AIRateLimitError(
                            "Gemini rate limit reached. Please wait a moment and try again."
                        )
                    else:
                        last_error = AIProviderError(
                            "Gemini is temporarily unavailable. Please try again shortly."
                        )
                    if attempt < self.max_retries:
                        self._sleep(self.backoff_seconds * (2**attempt))
                        continue
                    raise last_error from exc
                raise AIProviderError("Gemini returned an unexpected error. Please try again.") from exc
            except (TimeoutError, ConnectionError, OSError) as exc:
                logger.warning("Gemini network error (attempt=%s): %s", attempt + 1, exc)
                last_error = AIProviderError(
                    "Could not reach Gemini. Check your internet connection and try again."
                )
                if attempt < self.max_retries:
                    self._sleep(self.backoff_seconds * (2**attempt))
                    continue
                raise last_error from exc
            except Exception as exc:  # SDK transport errors (e.g. httpx timeouts)
                logger.warning("Gemini call failed (attempt=%s): %s", attempt + 1, exc)
                last_error = AIProviderError("Could not reach Gemini. Check your internet connection and try again.")
                if attempt < self.max_retries:
                    self._sleep(self.backoff_seconds * (2**attempt))
                    continue
                raise last_error from exc

            text = getattr(response, "text", None)
            if not text or not text.strip():
                raise AIProviderError("Gemini returned an empty response. Please try again.")

            cleaned = _strip_code_fence(text)
            try:
                payload = json.loads(cleaned)
            except json.JSONDecodeError as exc:
                logger.warning("Gemini returned non-JSON text: %s", text[:300])
                raise AIProviderError("Gemini returned an unreadable response. Please try again.") from exc

            try:
                return schema.model_validate(payload)
            except ValidationError as exc:
                logger.warning("Gemini JSON failed schema validation: %s", exc)
                raise AIProviderError("Gemini returned an unexpected response format. Please try again.") from exc

        raise last_error or AIProviderError("Gemini request failed.")


def _extract_status(exc: Exception) -> int | None:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    try:
        return int(code)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
