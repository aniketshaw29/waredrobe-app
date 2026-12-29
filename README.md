# Vestiaire — Personal Wardrobe & AI Stylist

A local-first web application that turns your wardrobe into a private digital closet and a personal AI fashion stylist. Upload photographs of your clothes, organise and browse them in a premium image-first gallery, and let Google Gemini build occasion-, weather-, location- and group-aware outfits using **only the items you own**.

> **Status:** complete — all seven delivery phases implemented (see [DEVELOPMENT.md](DEVELOPMENT.md) for the phase-by-phase log).

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn-style UI, Lucide icons |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Pydantic v2, Alembic |
| Database | SQLite (local file) + local image uploads |
| AI | Google Gemini via the official `google-genai` SDK (optional) |
| Weather | Open-Meteo (free, keyless) with manual override |

## Project structure

```
.
├── backend/            FastAPI API, SQLite database, uploads, tests
│   ├── app/            api, models, schemas, services, repositories, ai, prompts, core, database
│   ├── migrations/     Alembic migrations
│   ├── uploads/        locally stored clothing photographs (gitignored)
│   └── tests/          pytest suite (Gemini mocked)
├── frontend/           React + Vite single-page app
└── docs (README, DEVELOPMENT, ARCHITECTURE, API_DOCUMENTATION, TODO)
```

## Setup

Prerequisites: Python 3.12+, Node.js 20+ (npm), Git.

### 1. Environment

```bash
cp .env.example .env
# Edit .env and add GEMINI_API_KEY (optional — everything except AI features works without it)
```

### 2. Backend

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8001
```

The API runs at `http://127.0.0.1:8001` (interactive docs at `/docs`). The SQLite database (`backend/wardrobe.db`) and `backend/uploads/` are created automatically.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5174`. Vite proxies `/api` and `/uploads` to the backend on port `8001`.

## Tests

```bash
# Backend — 121 tests; Gemini is fully mocked (no network or API key needed)
cd backend && pytest

# Frontend — 71 tests (Vitest + Testing Library, mocked API layer)
cd frontend && npm test

# Type-check and production build
cd frontend && npm run build
```

The backend suite covers clothing CRUD, upload validation (type/size/resize), category trees, outfit validation and persistence, weather mapping, recommendation prompt building and output validation, invalid AI responses, rate-limit/retry handling, stats, settings masking, SQLite backup snapshots and JSON/CSV exports. The frontend suite covers API client request/error handling, utilities, shared components and the Dashboard, Stylist, Outfit Builder, Saved Outfits and Settings pages.

## Features at a glance

- **My Wardrobe** — image-first gallery with search, filters (category, subcategory, colour, style, season, brand, favourites), sorting and detail views.
- **Add Clothing** — drag-and-drop upload with optional "Analyse with AI" suggestions you review before saving; custom categories and subcategories.
- **AI Stylist** — occasion, group, dress preference, weather (Open-Meteo or manual) and extra instructions produce 3–5 validated looks built only from real wardrobe items, with explanations, ratings, save-to-outfits and session history.
- **Outfit Builder** — compose looks role by role (top, bottom, footwear, multiple accessories, optional layering), with an optional AI compatibility second opinion.
- **Saved Outfits** — favourite, edit details or pieces, view grouped items, get AI styling advice, delete.
- **Dashboard & Settings** — wardrobe overview, Gemini key/model management (key stored locally and always masked), default location/style, upload limits, SQLite backup download, wardrobe JSON/CSV export and app info.

All non-AI features work fully without a Gemini API key.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — architecture and design decisions
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — REST API reference
- [DEVELOPMENT.md](DEVELOPMENT.md) — phased implementation log
- [TODO.md](TODO.md) — pending tasks and ideas
