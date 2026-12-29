"""Reusable prompt templates stored as plain text files in this directory."""
from __future__ import annotations

from pathlib import Path

PROMPTS_DIR = Path(__file__).resolve().parent


def load_prompt(name: str) -> str:
    path = PROMPTS_DIR / f"{name}.txt"
    if not path.is_file():
        raise FileNotFoundError(f"Prompt template '{name}' not found at {path}")
    return path.read_text(encoding="utf-8").strip()


def render_prompt(name: str, **values: object) -> str:
    template = load_prompt(name)
    for key, value in values.items():
        template = template.replace("{{" + key + "}}", str(value))
    return template
