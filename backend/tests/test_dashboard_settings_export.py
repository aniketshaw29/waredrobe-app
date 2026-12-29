from __future__ import annotations

import csv
import io
import json
import sqlite3

from tests.conftest import clothing_form


def add_item(client, image_file, **overrides):
    response = client.post(
        "/api/clothing",
        data=clothing_form(**overrides),
        files={"image": image_file()},
    )
    assert response.status_code == 201, response.text
    return response.json()


# ---------------------------------------------------------------------------
# Stats
# ---------------------------------------------------------------------------
def test_stats_on_empty_database(client):
    response = client.get("/api/clothing/stats")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 0
    assert body["upper_wear"] == 0
    assert body["favourites"] == 0
    assert [c["category"] for c in body["category_breakdown"]] == [
        "Upper Wear",
        "Bottom Wear",
        "Footwear",
        "Accessories",
    ]
    assert all(c["count"] == 0 for c in body["category_breakdown"])
    assert body["recently_added"] == []
    assert body["favourite_outfits"] == []
    assert body["total_outfits"] == 0
    assert body["favourite_outfit_count"] == 0


def test_stats_aggregates_clothing_and_outfits(client, image_file):
    tee = add_item(client, image_file, name="Tee", is_favourite="true")
    add_item(client, image_file, name="Shirt", subcategory="Formal Shirt", primary_colour="Blue")
    add_item(client, image_file, name="Jeans", category="Bottom Wear", subcategory="Jeans", primary_colour="Blue")
    add_item(client, image_file, name="Sneakers", category="Footwear", subcategory="Sneakers")
    watch = add_item(client, image_file, name="Watch", category="Accessories", subcategory="Watch", is_favourite="true")

    outfit = client.post(
        "/api/outfits",
        json={
            "name": "Favourite look",
            "is_favourite": True,
            "items": [
                {"clothing_item_id": tee["id"], "role": "upper"},
                {"clothing_item_id": watch["id"], "role": "accessory"},
            ],
        },
    )
    assert outfit.status_code == 201
    client.post(
        "/api/outfits",
        json={"name": "Other look", "items": [{"clothing_item_id": tee["id"], "role": "upper"}]},
    )

    body = client.get("/api/clothing/stats").json()
    assert body["total"] == 5
    assert body["upper_wear"] == 2
    assert body["bottom_wear"] == 1
    assert body["footwear"] == 1
    assert body["accessories"] == 1
    assert body["favourites"] == 2
    breakdown = {c["category"]: c["count"] for c in body["category_breakdown"]}
    assert breakdown == {"Upper Wear": 2, "Bottom Wear": 1, "Footwear": 1, "Accessories": 1}
    # Recently added: newest first, limited to 6, includes image_url
    assert [item["name"] for item in body["recently_added"]][:3] == ["Watch", "Sneakers", "Jeans"]
    assert body["recently_added"][0]["image_url"].startswith("/uploads/")
    # Favourite outfits only
    assert [o["name"] for o in body["favourite_outfits"]] == ["Favourite look"]
    assert body["total_outfits"] == 2
    assert body["favourite_outfit_count"] == 1


def test_stats_include_custom_categories_in_use(client, image_file):
    category = client.post("/api/categories", json={"name": "Ethnic Wear"}).json()
    client.post(f"/api/categories/{category['id']}/subcategories", json={"name": "Kurta"})
    add_item(client, image_file, name="Silk Kurta", category="Ethnic Wear", subcategory="Kurta")
    body = client.get("/api/clothing/stats").json()
    breakdown = {c["category"]: c["count"] for c in body["category_breakdown"]}
    assert breakdown["Ethnic Wear"] == 1
    assert body["total"] == 1
    assert body["upper_wear"] == 0


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------
def test_get_settings_defaults(client):
    response = client.get("/api/settings")
    assert response.status_code == 200
    body = response.json()
    assert body["default_location"] == ""
    assert body["temperature_unit"] == "celsius"
    assert body["default_outfit_style"] == "Smart casual"
    assert body["gemini_api_key_configured"] is False
    assert body["gemini_api_key_masked"] is None
    assert body["gemini_key_source"] == "none"
    assert body["max_upload_mb"] == 5  # from test env override
    assert body["image_max_dimension"] == 1600
    assert "gemini-2.5-flash" in body["gemini_models"]
    assert body["app_version"] == "1.0.0"
    assert body["uploads_dir"]


def test_update_settings_and_key_masking(client):
    response = client.put(
        "/api/settings",
        json={
            "default_location": "  Bengaluru  ",
            "temperature_unit": "fahrenheit",
            "default_outfit_style": "Formal",
            "default_gemini_model": "gemini-2.5-pro",
            "max_upload_mb": 8,
            "image_max_dimension": 1200,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["default_location"] == "Bengaluru"
    assert body["temperature_unit"] == "fahrenheit"
    assert body["default_outfit_style"] == "Formal"
    assert body["default_gemini_model"] == "gemini-2.5-pro"
    assert body["max_upload_mb"] == 8
    assert body["image_max_dimension"] == 1200
    assert body["gemini_api_key_configured"] is False

    # Store a key -> masked, never returned in clear text
    response = client.put("/api/settings", json={"gemini_api_key": "AIzaSyTESTKEY-9876"})
    assert response.status_code == 200
    body = response.json()
    assert body["gemini_api_key_configured"] is True
    assert body["gemini_api_key_masked"] == "••••••••9876"
    assert body["gemini_key_source"] == "settings"
    assert "AIzaSyTESTKEY-9876" not in response.text
    assert client.get("/api/ai/status").json()["configured"] is True

    # Persisted
    again = client.get("/api/settings").json()
    assert again["default_location"] == "Bengaluru"
    assert again["gemini_api_key_masked"] == "••••••••9876"

    # Clear the key
    body = client.put("/api/settings", json={"clear_gemini_api_key": True}).json()
    assert body["gemini_api_key_configured"] is False
    assert body["gemini_api_key_masked"] is None
    assert body["gemini_key_source"] == "none"
    assert client.get("/api/ai/status").json()["configured"] is False


def test_settings_validation(client):
    assert client.put("/api/settings", json={"temperature_unit": "kelvin"}).status_code == 422
    assert client.put("/api/settings", json={"default_outfit_style": "Boho"}).status_code == 422
    assert client.put("/api/settings", json={"default_gemini_model": "gpt-4o"}).status_code == 422
    assert client.put("/api/settings", json={"max_upload_mb": 0}).status_code == 422
    assert client.put("/api/settings", json={"max_upload_mb": 100}).status_code == 422
    assert client.put("/api/settings", json={"image_max_dimension": -1}).status_code == 422


def test_upload_limit_setting_is_used_by_clothing_upload(client, image_file):
    client.put("/api/settings", json={"max_upload_mb": 1})
    response = client.post(
        "/api/clothing",
        data=clothing_form(),
        files={"image": ("big.png", b"\x89PNG\r\n\x1a\n" + b"0" * (2 * 1024 * 1024), "image/png")},
    )
    assert response.status_code == 400
    assert "too large" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------
def test_backup_download_is_a_valid_sqlite_copy(client, image_file):
    item = add_item(client, image_file, name="Backup Tee")
    client.post(
        "/api/outfits",
        json={"name": "Backup look", "items": [{"clothing_item_id": item["id"], "role": "upper"}]},
    )

    response = client.get("/api/export/backup")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/octet-stream")
    assert "attachment" in response.headers["content-disposition"]
    assert "vestiaire-backup-" in response.headers["content-disposition"]
    assert response.content[:16] == b"SQLite format 3\x00"

    # The downloaded bytes form a complete database with our data
    import tempfile
    from pathlib import Path

    with tempfile.TemporaryDirectory() as tmp:
        copy_path = Path(tmp) / "copy.db"
        copy_path.write_bytes(response.content)
        conn = sqlite3.connect(copy_path)
        try:
            count = conn.execute("SELECT COUNT(*) FROM clothing_items WHERE name = 'Backup Tee'").fetchone()[0]
            outfits = conn.execute("SELECT COUNT(*) FROM outfits").fetchone()[0]
            categories = conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0]
        finally:
            conn.close()
    assert count == 1
    assert outfits == 1
    assert categories >= 4


def test_wardrobe_export_json(client, image_file):
    tee = add_item(
        client,
        image_file,
        name="Export Tee",
        brand="Uniqlo",
        purchase_price="999.50",
        purchase_date="2025-01-10",
        notes="Comfy, \"quoted\"",
        is_favourite="true",
    )
    add_item(client, image_file, name="Export Jeans", category="Bottom Wear", subcategory="Jeans", primary_colour="Blue")
    client.post(
        "/api/outfits",
        json={
            "name": "Export look",
            "tags": ["travel"],
            "items": [
                {"clothing_item_id": tee["id"], "role": "upper"},
            ],
        },
    )

    response = client.get("/api/export/wardrobe", params={"format": "json"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert "attachment" in response.headers["content-disposition"]
    assert ".json" in response.headers["content-disposition"]
    body = json.loads(response.content)
    assert body["app"] == "Vestiaire API"
    assert body["exported_at"]
    assert len(body["clothing_items"]) == 2
    names = [item["name"] for item in body["clothing_items"]]
    assert names == ["Export Tee", "Export Jeans"]
    tee_data = body["clothing_items"][0]
    assert tee_data["brand"] == "Uniqlo"
    assert tee_data["purchase_price"] == 999.5
    assert tee_data["notes"] == 'Comfy, "quoted"'
    assert tee_data["is_favourite"] is True
    assert tee_data["image_url"].startswith("/uploads/")
    # Categories (with subcategories) and outfits are included
    assert [c["name"] for c in body["categories"]][:4] == ["Upper Wear", "Bottom Wear", "Footwear", "Accessories"]
    assert "T-Shirt" in [s["name"] for s in body["categories"][0]["children"]]
    assert len(body["outfits"]) == 1
    assert body["outfits"][0]["name"] == "Export look"
    assert body["outfits"][0]["items"][0]["clothing_item"]["name"] == "Export Tee"


def test_wardrobe_export_csv(client, image_file):
    add_item(
        client,
        image_file,
        name="CSV Tee, quoted",
        brand="H&M",
        purchase_price="499.00",
        purchase_date="2025-03-02",
        notes="Line one\nLine two",
        is_favourite="true",
    )
    add_item(client, image_file, name="CSV Jeans", category="Bottom Wear", subcategory="Jeans", primary_colour="Blue")

    response = client.get("/api/export/wardrobe", params={"format": "csv"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert ".csv" in response.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert len(rows) == 2
    assert rows[0]["name"] == "CSV Tee, quoted"
    assert rows[0]["brand"] == "H&M"
    assert rows[0]["purchase_price"] == "499.0" or float(rows[0]["purchase_price"]) == 499.0
    assert rows[0]["purchase_date"] == "2025-03-02"
    assert rows[0]["notes"] == "Line one\nLine two"
    assert rows[0]["is_favourite"] == "true"
    assert rows[1]["name"] == "CSV Jeans"
    assert rows[1]["is_favourite"] == "false"
    assert rows[1]["brand"] == ""
    assert rows[1]["category"] == "Bottom Wear"
    assert rows[0]["image_url"].startswith("/uploads/")
    assert "subcategory" in rows[0] and "sleeve_type" in rows[0]


def test_export_format_validation_and_empty_exports(client):
    assert client.get("/api/export/wardrobe", params={"format": "xml"}).status_code == 422
    empty_csv = client.get("/api/export/wardrobe", params={"format": "csv"})
    assert empty_csv.status_code == 200
    lines = [line for line in empty_csv.text.splitlines() if line.strip()]
    assert len(lines) == 1  # header only

    empty_json = client.get("/api/export/wardrobe", params={"format": "json"}).json()
    assert empty_json["clothing_items"] == []
    assert empty_json["outfits"] == []
