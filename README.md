# Vestiaire — Personal Wardrobe & AI Stylist

A local-first web application that turns your wardrobe into a private digital closet and a personal AI fashion stylist. Upload photographs of your clothes, organise and browse them in a premium image-first gallery, and let Google Gemini build occasion-, weather-, location- and group-aware outfits using **only the items you own**.

> **Status:** under active development — see [DEVELOPMENT.md](DEVELOPMENT.md) for progress.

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
uvicorn app.main:app --reload --port 8000
```

The API runs at `http://127.0.0.1:8000` (interactive docs at `/docs`). The SQLite database (`backend/wardrobe.db`) and `backend/uploads/` are created automatically.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/uploads` to the backend.

## Tests

```bash
# Backend
cd backend && pytest

# Frontend
cd frontend && npm test
```

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — architecture and design decisions
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — REST API reference
- [DEVELOPMENT.md](DEVELOPMENT.md) — phased implementation log
- [TODO.md](TODO.md) — pending tasks and ideas
