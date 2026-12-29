# Architecture

Vestiaire is a local-first application: a React single-page app talks to a FastAPI REST backend that persists everything to a local SQLite database and an uploads folder. Google Gemini is an optional enhancement for AI features, and Open-Meteo provides keyless weather data.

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

## Backend

```
backend/app/
├── main.py                  # create_app(settings), lifespan: create_all + seed categories, exception handlers
├── api/
│   ├── deps.py              # get_db, get_settings_dep, get_gemini_client
│   ├── router.py            # /api router aggregation
│   └── routers/             # health, categories, clothing, ai, weather, recommendations, outfits, settings, export
├── core/
│   ├── config.py            # pydantic-settings Settings (.env, CORS, DB URL, uploads dir)
│   ├── constants.py         # option lists, role mappings, default categories, default settings
│   └── exceptions.py        # AppError hierarchy → JSON {"detail": ...}
├── database/                # SQLAlchemy 2 engine/session/base + init helpers (FK pragma ON)
├── models/                  # category, clothing, outfit, history, setting
├── repositories/            # data access per aggregate (+ stats helpers)
├── services/                # clothing, category, outfit, recommendation, settings, stats, weather
├── ai/
│   ├── gemini_client.py     # google-genai wrapper: JSON schema output, retries, Pydantic validation
│   ├── schemas.py           # AI-facing Pydantic response schemas (sentinel strings, no Optional)
│   ├── image_analysis.py    # photo → sanitised clothing suggestions
│   ├── compatibility.py     # item set → score/verdict/analyses/improvements
│   ├── styling_advice.py    # item set → advice + tips
│   ├── outfit_recommender.py# wardrobe metadata + brief → structured outfits
│   ├── recommendation_validator.py # rejects unknown IDs, wrong roles, duplicates, missing roles
│   └── context.py           # prompt rendering / wardrobe metadata formatting
├── prompts/                 # plain-text prompt templates (image_analysis, compatibility, styling_advice, outfit_recommendation)
├── schemas/                 # request/response Pydantic models
└── utils/files.py           # upload saving, Pillow validation/resize, deletion
migrations/                  # Alembic (0001_initial_schema)
uploads/YYYY/MM/<uuid>.<ext> # locally stored clothing photos (gitignored)
```

### Request flow

`router → service → repository → model`. Routers stay thin (dependency wiring, status codes); services enforce business rules and raise `AppError` subclasses; repositories own SQLAlchemy queries. Pydantic schemas validate input and serialise output.

- **App factory:** `create_app(settings)` stores settings, engine and session factory on `app.state`, so tests can inject an isolated SQLite file and uploads directory.
- **Errors:** `BadRequestError` (400), `NotFoundError` (404), `AINotConfiguredError` (503), `AIRateLimitError` (429), `AIProviderError` (502) are mapped to `{"detail": "..."}`.
- **Database:** SQLite with `PRAGMA foreign_keys=ON`. Tables: `categories` (self-referencing tree), `clothing_items`, `outfits`, `outfit_items` (unique `(outfit_id, clothing_item_id)`), `outfit_recommendation_history`, `app_settings` (key/JSON value).

### Uploads

`POST /api/clothing` accepts multipart form data. The file is validated by Pillow (JPEG/PNG/WebP), size-checked against the effective `max_upload_mb` setting, downscaled to `image_max_dimension` when non-zero, saved under `uploads/YYYY/MM/<uuid>.<ext>`, and referenced by the relative `image_path`. `ClothingItem.image_url` exposes `/uploads/<image_path>`. Replacing or deleting a photo removes the old file.

### Settings precedence

Effective settings merge built-in defaults → values stored in `app_settings` → environment variables. The Gemini key resolves from stored settings first, then `GEMINI_API_KEY`. `GET /api/settings` never returns the full key — only `gemini_api_key_configured`, a masked form and the source (`settings` / `env` / `none`). Upload limits, image dimension, model, key, default location and default dress preference are read at call time, so changes apply immediately.

### AI pipeline

1. Services build a prompt from a template in `app/prompts/` plus structured context.
2. `GeminiClient.generate_structured()` calls `google-genai` with `response_mime_type="application/json"`, a `response_schema` and `temperature=0.4`. It retries with exponential backoff on 429/5xx/network errors (max 2 retries), does not retry 400/401/403, strips code fences and validates output with Pydantic. Missing key → `AINotConfiguredError`; exhausted quota → `AIRateLimitError`; other failures → `AIProviderError`.
3. AI-facing schemas use empty-string/zero sentinels instead of `Optional` for Gemini compatibility; services sanitise sentinel values into `null`.
4. **Image analysis** returns suggestions only — nothing is saved until the user reviews and applies them.
5. **Recommendations** send wardrobe *metadata* (no images) to Gemini. `recommendation_validator.py` verifies every suggested outfit uses real wardrobe item IDs, assigns each item to a role compatible with its category (including excluding non-layering uppers from the `layering` role), prevents duplicate pieces and duplicate outfits, and requires upper + bottom + footwear. Invalid outfits are counted in `rejected_count`; if every outfit is invalid the endpoint returns `502`. Accepted results and history are persisted.
6. **Weather** uses Open-Meteo geocoding + forecast with WMO code mapping and rain detection; failures degrade to an `available: false` response, and manual weather text is parsed locally as an override.

### Privacy & degradation

- Images and wardrobe data stay on disk; only explicit AI calls send compact item metadata (or a single image for image analysis) to Gemini.
- Without a Gemini key, all non-AI features work; AI endpoints and UI surfaces clearly explain how to configure a key.

## Frontend

```
frontend/src/
├── App.tsx              # routes, lazy-loaded pages with Suspense fallback, Sonner toaster
├── layouts/             # AppLayout: responsive sidebar + mobile sheet
├── pages/               # Dashboard, Wardrobe, ClothingDetail, ClothingForm (add/edit), Stylist,
│                        # OutfitBuilder, SavedOutfits, Settings, NotFound
├── components/
│   ├── ui/              # shadcn-style primitives (button, input, dialog, select, badge, …)
│   ├── common/          # PageHeader, EmptyState, ConfirmDialog, FormField, ItemImage
│   ├── clothing/        # ClothingCard, filter controls, AI suggestion panel
│   ├── outfits/         # OutfitItemTile, RecommendedOutfitCard
│   └── stylist/         # brief/weather helper components
├── hooks/               # useAiStatus, useCategories, useDebouncedValue
├── lib/                 # constants (mirror backend options), colours, utils/formatting
├── services/api.ts      # typed fetch client, ApiError, multipart upload, export URLs
├── types/               # shared TypeScript interfaces
└── test/                # Vitest setup + fixtures
```

- **Routing:** `/` dashboard, `/wardrobe`, `/wardrobe/:id`, `/wardrobe/:id/edit`, `/add`, `/stylist`, `/builder`, `/builder/:outfitId`, `/outfits`, `/settings`. Pages are code-split with `React.lazy`.
- **API client:** central `request()` wrapper prefixes `/api`, flattens FastAPI validation errors into readable messages, converts 204 responses and network failures (`status: 0`) into `ApiError`.
- **Images:** `assetUrl()` resolves relative upload paths; the Vite dev server proxies `/api` and `/uploads` to `127.0.0.1:8000`.
- **State:** local component state + small hooks; no global store. Pages handle loading skeletons, empty states, error states with retry, and optimistic favourite toggles where appropriate.
- **Design:** warm off-white surfaces, charcoal ink, serif display headings (`font-display`) with a clean sans body, generous whitespace, editorial cards and subtle motion.

## Testing

- **Backend (`pytest`):** per-test isolated app/DB/uploads via `conftest.py` fixtures; Gemini is mocked through `FakeAI` + `app.dependency_overrides[get_gemini_client]`; covers CRUD, upload validation, categories, filters, outfits and validation matrix, weather mapping, recommendation prompting/validation/endpoints, invalid AI output, retries/rate limits, stats, settings masking/validation, backup snapshot integrity and JSON/CSV exports.
- **Frontend (`vitest` + Testing Library, jsdom):** API client request/error handling, utilities, shared components, and page-level tests for Dashboard, Stylist, Outfit Builder, Saved Outfits and Settings using mocked `@/services/api`.
