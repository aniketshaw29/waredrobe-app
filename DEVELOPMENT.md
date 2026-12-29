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

## Phase 5 — Manual Outfit Builder & Saved Outfits
- Backend
  - `OutfitRepository` (list/search/favourite/sort, counts, favourites, empty-outfit pruning) and `OutfitService` with role validation: role ↔ category compatibility, no duplicate pieces, max one upper/bottom/footwear, up to 12 accessories and 3 layering pieces, all item IDs must exist; failed updates leave existing outfits untouched.
  - Endpoints: `GET/POST /api/outfits`, `GET/PUT/DELETE /api/outfits/{id}`, `PATCH /api/outfits/{id}/favourite`.
  - Deleting a clothing item cascades out of outfits and prunes outfits that become empty.
- Frontend
  - `OutfitBuilderPage`: role-tabbed wardrobe picker (upper, bottom, footwear, accessories, layering) with search, selected-state and "in outfit" markers; live preview slots; multi-select accessories and up to 3 layering pieces; details form (name, occasion, tags, notes); AI compatibility check (graceful without key); create and edit (`/builder/:outfitId`) modes.
  - `SavedOutfitsPage`: photo-collage outfit cards, search/favourites/sort, favourite toggle, view-items dialog with grouped photos and AI styling advice, edit-details dialog, delete confirmation, empty/filter/error/loading states.
- Tests: 110 passing (outfit creation, role/category matrix, duplicates, limits, partial updates/item replacement, favourites, filters, cascade + pruning, repository stats).

## Phase 6 — Dashboard, Settings, Backup & Export
- Backend
  - `StatsService` + `GET /api/clothing/stats`: totals per built-in category, custom categories in use, favourites, recent items, total/favourite outfits, favourite outfit previews.
  - Settings router: `GET /api/settings`, `PUT /api/settings` with validation; stored Gemini key is masked and never returned; runtime settings (upload size, image max dimension, Gemini model/key, default location/style) take effect immediately.
  - Export router: `GET /api/export/backup` (SQLite online backup API → downloadable `.db` snapshot, temp file cleaned up after response), `GET /api/export/wardrobe?format=json|csv`.
- Frontend
  - `DashboardPage`: onboarding for empty wardrobes, stat cards, category composition with links into filtered wardrobe, favourite outfit mini-cards, recently added gallery with favourite toggling.
  - `SettingsPage`: Gemini key management (masked display, show/hide input, replace/remove, key source), model picker, location/unit/default style, upload limits and image dimension, backup + JSON/CSV export downloads, app info and privacy notes, dirty-state save/reset.
  - Wardrobe page now accepts `?category=` and `?favourites=true` query params for deep links from the dashboard.
- Tests: 121 passing (stats aggregation incl. custom categories, settings defaults/update/masking/validation/runtime upload limit, backup snapshot integrity, JSON/CSV exports, format validation, empty exports).

## Phase 7 — Testing & Polish
- Frontend test stack: Vitest + jsdom + Testing Library + `@testing-library/user-event`; `src/test/setup.ts` polyfills browser APIs needed by Radix primitives; shared fixtures in `src/test/fixtures.ts`.
- Suites added (12 files, 71 tests): `utils`, `colours`, `services/api` (query strings, multipart payloads, validation-error flattening, unreachable-server errors, export URLs), `EmptyState`, `ConfirmDialog`, `ClothingCard`, `RecommendedOutfitCard`, and page tests for Dashboard, Stylist (brief → generate → save, fresh looks, errors/retry, history dialog, no-key state), Outfit Builder (role picking, save payload, toggle/remove, compatibility, edit mode, error/empty states), Saved Outfits (list, search/favourites filters, favourite toggle, details edit, view dialog with styling advice, delete, error state) and Settings (masked key, remove key, env source, dirty-state save of only changed fields, validation, reset, error retry).
- Polish: route-level code splitting (`React.lazy` + `Suspense` fallback) cut the initial JS bundle below the 500 kB warning threshold; `*.tsbuildinfo` removed from version control.
- README updated with feature overview and test/build commands; final verification: backend 121 passed, frontend 71 passed, `npm run build` succeeds.
