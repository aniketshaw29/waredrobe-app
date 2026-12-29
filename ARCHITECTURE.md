# Architecture

Vestiaire is a local-first application with a React SPA and a FastAPI REST backend persisting to SQLite and a local uploads folder.

## High-level

```
React (Vite, Tailwind)  ──/api──▶  FastAPI routers
        │                              │
        │                              ├─ services (business rules)
        │                              ├─ repositories (data access)
        │                              ├─ ai services ──▶ Gemini API (optional)
        │                              ├─ weather service ──▶ Open-Meteo
        │                              ▼
        └──/uploads──────────  local uploads/ + SQLite (wardrobe.db)
```

- **Layers:** routers → services → repositories → models. Pydantic schemas validate requests and serialise responses. AI response schemas live in `app/ai/schemas.py`.
- **App factory:** `create_app(settings)` allows tests to inject an isolated SQLite file and uploads directory.
- **Privacy:** clothing images stay on disk (`uploads/YYYY/MM/<uuid>.<ext>`); only compact text metadata (and, for explicit image analysis, a single image) is sent to Gemini.
- **Degradation:** without a Gemini key, every non-AI feature works and AI endpoints return a clear `503` with a helpful message.
- **Data integrity:** foreign keys enforced in SQLite via `PRAGMA foreign_keys=ON`; cascades clean up outfit items when an outfit or clothing item is deleted.

See section logs in [DEVELOPMENT.md](DEVELOPMENT.md) for phase details.
