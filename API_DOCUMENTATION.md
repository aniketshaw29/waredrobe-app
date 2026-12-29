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

## Recommendation & outfit endpoints
_Documented as implemented in later phases._
