# Development Log

## Phase 1 — Project Foundation

- Initialized Git repository with `.gitignore` protecting `.env`, SQLite databases, uploads and build artefacts.
- Backend: FastAPI app factory, pydantic-settings configuration (`.env` support), SQLite + SQLAlchemy 2 session with foreign-key enforcement, Alembic initial migration, category seeding, health endpoint.
- Frontend: Vite + React + TypeScript + Tailwind + shadcn-style UI primitives, responsive sidebar layout with mobile sheet navigation, all seven routes scaffolded.
- Added `.env.example`, `README.md` and docs skeleton.
- Tests: backend health test, frontend build.
