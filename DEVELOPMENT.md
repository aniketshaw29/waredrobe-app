# Development Log

## Phase 1 — Project Foundation
- Initialized Git repository, `.gitignore` (protects `.env`, DB, uploads, build output), `.env.example`.
- Backend: FastAPI app factory, pydantic-settings config, SQLAlchemy 2 + SQLite (foreign keys ON), Alembic initial migration, default category seeding, health endpoint.
- Frontend: Vite + React + TypeScript + Tailwind + shadcn-style UI primitives, responsive sidebar with mobile sheet, seven routes scaffolded.
- Docs: README, ARCHITECTURE, API_DOCUMENTATION, DEVELOPMENT, TODO.

## Phase 2 — Wardrobe Management
- Backend
  - Category tree API (`GET/POST/DELETE /api/categories`, custom subcategories) backed by self-referencing `categories` table; built-ins protected, custom categories in use cannot be deleted.
  - Clothing CRUD: multipart create with image, JSON partial update, image replacement, favourite toggle, delete (removes local file).
  - Local image pipeline (`utils/files.py`): type/size validation, Pillow verification, EXIF transpose, optional downscale (`image_max_dimension`), organized `uploads/YYYY/MM/<uuid>` storage, safe deletion.
  - Gallery queries: search, filters (category, subcategory, colour, style, season, brand, favourites), sorting (recent, oldest, name, category), dynamic filter options endpoint.
- Frontend
  - My Wardrobe gallery (image-first cards, responsive grid), filter bar, search with debounce, sorting, favourite toggle, empty/loading/error states.
  - Clothing detail page with metadata, notes, favourite/edit/delete.
  - Add/Edit clothing form with drag-and-drop image picker, dependent category/subcategory selects, custom category manager dialog, validation.
- Tests: 24 passing (categories, clothing CRUD, image validation, filters/sorting).

## Phase 3 — Gemini Integration
- `GeminiClient` wrapping official `google-genai` SDK: JSON schema output, Pydantic validation, retries with exponential backoff on 429/5xx/network errors, clear auth/rate-limit/provider errors.
- Prompt templates moved into `app/prompts/*.txt` with a simple `{{placeholder}}` renderer.
- Services: `ImageAnalysisService` (photo → sanitised attributes, blanks for uncertain values), `OutfitCompatibilityService`, `StylingAdviceService`.
- Endpoints: `GET /api/ai/status`, `POST /api/ai/analyze-clothing`, `POST /api/ai/compatibility`, `POST /api/ai/styling-advice`.
- API key resolution: Settings DB value (entered in UI) falls back to `GEMINI_API_KEY` env; never returned in full.
- Frontend: Add Clothing page "Analyse with AI" panel applies suggestions for review, flags AI-filled fields, degrades gracefully without a key.
- Tests: 50 passing (Gemini client retry/error handling with mocked SDK, sanitisation, AI endpoints with mocked dependency, 503 without key).

## Phase 4 — AI Outfit Stylist
- Backend
  - Weather service using Open-Meteo (geocoding + current conditions, no key): WMO code mapping, rain detection, graceful unavailability; `GET /api/weather`.
  - Outfit recommendation prompt (`app/prompts/outfit_recommendation.txt`) with structured JSON schema (`OutfitRecommendationBatchAI`), wardrobe metadata context (no images), weather/occasion/group/dress/instructions and anti-duplication hints.
  - Validator rejects outfits referencing unknown item IDs, wrong-category role assignments, non-layering pieces as layering, duplicate items, or missing required roles; de-duplicates outfits and reports `rejected_count`.
  - `RecommendationService`: wardrobe completeness checks, manual weather parsing, auto weather fallback, history persistence (`outfit_recommendation_history`).
  - Endpoints: `POST /api/recommendations`, `GET /api/recommendations/history`, `GET /api/recommendations/history/{id}`.
- Frontend
  - `StylistPage`: interactive brief (occasion + custom, group + custom, dress preference, live/manual weather with preview, instructions, 3–5 looks), skeleton loading, error recovery, outfit cards with item photos/explanations/rating, one-click save to outfits, recent sessions with full-session dialog, graceful "no Gemini key" guidance.
  - `RecommendedOutfitCard`, `OutfitItemTile` reusable outfit display components.
- Tests: 92 passing (weather mapping/errors, prompt building, validator matrix, recommendation endpoints, invalid AI ID handling, history).
