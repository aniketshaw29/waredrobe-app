# API Documentation

Base URL: `http://127.0.0.1:8000/api`

All errors return `{ "detail": "message" }` with an appropriate status code. Validation errors return `422` with FastAPI's structured detail array.

## Health

### `GET /health`
Returns `{ "status": "ok", "app": "Vestiaire API", "version": "1.0.0" }`.

## Categories

### `GET /categories`
Returns the category tree: `[{ id, name, parent_id, is_custom, sort_order, children: [...] }]`.

### `POST /categories`
Body `{ "name": "Ethnic Wear" }` → `201` with the new custom top-level category. `409` if duplicate.

### `POST /categories/{category_id}/subcategories`
Body `{ "name": "Kurta" }` → `201` with the new custom subcategory. Parent must be a top-level category.

### `DELETE /categories/{category_id}`
`204`. Only custom categories can be deleted; returns `409` if clothing items still reference it.

## Clothing

### `GET /clothing`
Query parameters (all optional): `search`, `category`, `subcategory`, `colour` (matches primary or secondary), `style`, `season`, `brand`, `favourites=true`, `sort=recent|oldest|name|category`.
Returns an array of clothing items including `image_url` (`/uploads/...`).

### `GET /clothing/filter-options`
Returns `{ categories, subcategories: {category: [sub...]}, colours, styles, seasons, brands }`.

### `GET /clothing/stats`
Dashboard aggregates:
```json
{
  "total": 12, "upper_wear": 5, "bottom_wear": 3, "footwear": 2, "accessories": 2,
  "favourites": 4,
  "category_breakdown": [{ "category": "Upper Wear", "count": 5 }, "…"],
  "recently_added": ["…up to 6 clothing items…"],
  "favourite_outfits": ["…up to 4 outfits…"],
  "total_outfits": 3, "favourite_outfit_count": 1
}
```
Built-in categories are always listed (even at zero); custom categories appear when they contain items.

### `POST /clothing` (`multipart/form-data`)
Fields: `image` (file, required), `name`, `category`, `primary_colour` (required); optional `subcategory`, `secondary_colour`, `pattern`, `style`, `fabric`, `fit`, `sleeve_type`, `season`, `brand`, `purchase_price`, `purchase_date` (YYYY-MM-DD), `notes`, `is_favourite`.
→ `201` with the created item. Images are validated (JPG/PNG/WebP, max size setting, real image, min 10×10), optionally downscaled to the configured max dimension, and saved under `uploads/YYYY/MM/`.

### `GET /clothing/{id}` → item or `404`.

### `PUT /clothing/{id}` (JSON)
Partial update of metadata. Changing `category` without `subcategory` clears the subcategory. → updated item.

### `PUT /clothing/{id}/image` (`multipart/form-data`, field `image`)
Replaces the photo and deletes the old local file. → updated item.

### `PATCH /clothing/{id}/favourite` → toggles favourite.

### `DELETE /clothing/{id}` → `204`; removes DB row and local image.

## AI

AI endpoints return `503` with a clear message when no Gemini API key is configured. Provider errors return `502`; rate limit after retries returns `429`.

### `GET /ai/status`
Returns `{ configured, model, provider, message }`.

### `POST /ai/analyze-clothing` (`multipart/form-data`, field `image`)
Gemini analyses the photo and returns sanitised suggestions. Values that do not match the canonical option lists or categories are returned as `null` — uncertain attributes are never guessed.
```json
{
  "analysis": {
    "category": "Upper Wear",
    "subcategory": "T-Shirt",
    "primary_colour": "White",
    "secondary_colour": null,
    "pattern": "Solid",
    "style": "Casual",
    "fabric": "Cotton",
    "fit": null,
    "sleeve_type": "Half Sleeve",
    "suggested_name": "Classic White Tee",
    "notes": "Crew neck."
  }
}
```

### `POST /ai/compatibility`
Body `{ "item_ids": [1, 2], "occasion": "Office" }` (at least 2 items) → `{ score, verdict, colour_analysis, style_analysis, improvements[] }`.

### `POST /ai/styling-advice`
Body `{ "item_ids": [1, 2], "occasion": "Date", "name": "Evening look" }` → `{ advice, tips[] }`.

## Weather

### `GET /weather?location=Bengaluru`
Fetches live current weather from Open-Meteo (geocoding + forecast; no API key needed). Always returns `200`:
```json
{
  "available": true,
  "weather": {
    "source": "auto", "location": "Bengaluru, Karnataka, India",
    "temperature_c": 24.4, "feels_like_c": 26.1, "humidity": 65.0, "wind_kph": 12.2,
    "precipitation_mm": 0.0, "condition": "Partly cloudy",
    "summary": "Partly cloudy, 24°C (feels like 26°C), humidity 65%, wind 12 km/h",
    "is_rainy": false
  },
  "message": null
}
```
When Open-Meteo is unreachable or the place is unknown, `available` is `false` with a `message`; the app degrades gracefully.

## Recommendations (AI Stylist)

### `POST /recommendations`
Requires a configured Gemini key (`503` otherwise). Body:
```json
{
  "occasion": "Casual outing", "custom_occasion": null,
  "location": "Bengaluru", "weather_mode": "auto", "manual_weather": null,
  "group_type": "Friends", "custom_group": null,
  "dress_preference": "Smart casual",
  "additional_instructions": "I want to wear my white sneakers",
  "count": 3, "exclude_outfit_names": ["Weekend Classic"]
}
```
- `occasion` and `group_type` may be `"Custom occasion"` / `"Custom group"`, in which case the corresponding `custom_*` field is required.
- `weather_mode`: `"auto"` fetches live weather for `location` (falls back to `default_location`); `"manual"` uses `manual_weather` (best-effort temperature/rain parsing).
- `count` must be 3–5.
- The wardrobe must contain at least one Upper Wear, Bottom Wear and Footwear item (`400` otherwise).
- Prompt includes compact wardrobe metadata (ids, names, attributes — no images). Gemini returns structured JSON; every suggestion is validated against real item IDs, roles, duplicates and completeness. Invalid outfits are discarded (`rejected_count`); if none remain the API returns `502`.
- Each valid outfit is persisted in `outfit_recommendation_history`.

Response:
```json
{
  "history_id": 1, "occasion": "Casual outing", "location": "Bengaluru",
  "weather": { "source": "auto", "summary": "…", "…": "…" },
  "outfits": [
    {
      "name": "Smart Lunch",
      "upper": { "id": 5, "name": "Navy Blazer", "image_url": "/uploads/…", "…": "…" },
      "bottom": { "…": "…" }, "footwear": { "…": "…" },
      "accessories": [], "layering": [], "all_items": [],
      "why_it_works": "…", "colour_coordination": "…",
      "occasion_suitability": "…", "weather_suitability": "…",
      "styling_tips": ["…"], "rating": 9.1
    }
  ],
  "rejected_count": 0, "message": null
}
```

### `GET /recommendations/history?limit=20`
Most recent first. Each entry: `{ id, occasion, location, weather_context, group_type, user_preferences, recommendation_json, created_at }`.

### `GET /recommendations/history/{id}` → entry or `404`.

## Outfits (saved looks)

### `GET /outfits`
Query parameters: `favourite=true`, `search` (name/description/occasion), `sort=recent|oldest|name`. Returns saved outfits with embedded `items[]` (`id`, `clothing_item_id`, `role`, `clothing_item` full object including `image_url`).

### `POST /outfits`
```json
{
  "name": "Friday smart casual",
  "description": "Easy office look.",
  "occasion": "Office",
  "tags": ["work", "friday"],
  "is_favourite": false,
  "source": "manual",
  "items": [
    { "clothing_item_id": 1, "role": "upper" },
    { "clothing_item_id": 3, "role": "bottom" },
    { "clothing_item_id": 5, "role": "footwear" },
    { "clothing_item_id": 7, "role": "accessory" },
    { "clothing_item_id": 2, "role": "layering" }
  ]
}
```
Roles: `upper`, `bottom`, `footwear`, `accessory`, `layering`. Validation (`400` with a clear message):
- at least one item; each item at most once;
- `upper`/`bottom`/`footwear` max one each; up to 12 accessories; up to 3 layering pieces;
- every referenced item must exist;
- role ↔ category compatibility: `upper`/`layering` → Upper Wear, `bottom` → Bottom Wear, `footwear` → Footwear, `accessory` → Accessories.
`201` with the created outfit.

### `GET /outfits/{id}` → outfit or `404`.

### `PUT /outfits/{id}`
Partial update of `name`, `description`, `occasion`, `tags`, `is_favourite` and/or `items` (replaces the full item list, validated as above). A failed update leaves the outfit untouched.

### `PATCH /outfits/{id}/favourite` → toggles favourite.

### `DELETE /outfits/{id}` → `204`.

Deleting a clothing item that is used in outfits removes it from those outfits (via cascade); outfits that lose their last piece are pruned automatically.

## Settings

### `GET /settings`
Returns effective settings merged from defaults, stored values and environment:
```json
{
  "default_location": "Bengaluru",
  "temperature_unit": "celsius",
  "default_outfit_style": "Smart casual",
  "default_gemini_model": "gemini-2.5-flash",
  "max_upload_mb": 10,
  "image_max_dimension": 1600,
  "gemini_api_key_configured": true,
  "gemini_api_key_masked": "••••••••9876",
  "gemini_key_source": "settings",
  "gemini_models": ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro", "gemini-2.0-flash"],
  "app_version": "1.0.0",
  "data_dir": "/path/to/wardrobe.db",
  "uploads_dir": "/path/to/uploads"
}
```
The full API key is never returned. `gemini_key_source` is `settings`, `env` or `none`.

### `PUT /settings`
Partial update, any subset of:
`default_location` (string, ≤120), `temperature_unit` (`celsius|fahrenheit`), `default_outfit_style` (one of the dress preferences), `default_gemini_model` (one of `gemini_models`), `max_upload_mb` (1–50), `image_max_dimension` (0–8000, 0 = keep original), `gemini_api_key` (non-empty string stores/replaces the key; empty string removes the stored key), `clear_gemini_api_key` (`true` removes the stored key).
Returns the updated public settings. Invalid values return `422`.
Settings applied at runtime: upload size limit and downscale dimension are used for the next upload; Gemini key/model are used for subsequent AI calls; default location and style prefill the AI Stylist.

## Export & backup

### `GET /export/backup`
Downloads a consistent SQLite snapshot (`SQLite online backup API`) as `vestiaire-backup-YYYYMMDD-HHMMSS.db` (`application/octet-stream`). SQLite only.

### `GET /export/wardrobe?format=json|csv`
Downloads wardrobe data as an attachment (`vestiaire-wardrobe-<timestamp>.json|csv`).
- `json` (default): `{ app, version, exported_at, categories (tree), clothing_items[], outfits[] (with items) }`.
- `csv`: one row per clothing item with columns `id, name, category, subcategory, primary_colour, secondary_colour, pattern, style, fabric, fit, sleeve_type, season, brand, purchase_price, purchase_date, notes, is_favourite, image_path, image_url, created_at, updated_at`.
- Image binaries are not included in either export.
