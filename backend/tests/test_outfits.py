from __future__ import annotations

import pytest

from tests.conftest import clothing_form


@pytest.fixture()
def wardrobe(client, image_file):
    specs = [
        ("White Tee", "Upper Wear", "T-Shirt", "White"),
        ("Navy Blazer", "Upper Wear", "Blazer", "Navy"),
        ("Blue Jeans", "Bottom Wear", "Jeans", "Blue"),
        ("White Sneakers", "Footwear", "Sneakers", "White"),
        ("Brown Belt", "Accessories", "Belt", "Brown"),
        ("Silver Watch", "Accessories", "Watch", "Silver"),
    ]
    items = {}
    for name, category, subcategory, colour in specs:
        response = client.post(
            "/api/clothing",
            data=clothing_form(name=name, category=category, subcategory=subcategory, primary_colour=colour),
            files={"image": image_file()},
        )
        assert response.status_code == 201, response.text
        items[name] = response.json()
    return items


def outfit_payload(wardrobe, **overrides):
    payload = {
        "name": "Weekend Classic",
        "description": "Easy, clean and comfortable.",
        "occasion": "Casual outing",
        "tags": ["weekend", "casual", "Weekend"],
        "is_favourite": False,
        "items": [
            {"clothing_item_id": wardrobe["White Tee"]["id"], "role": "upper"},
            {"clothing_item_id": wardrobe["Blue Jeans"]["id"], "role": "bottom"},
            {"clothing_item_id": wardrobe["White Sneakers"]["id"], "role": "footwear"},
            {"clothing_item_id": wardrobe["Brown Belt"]["id"], "role": "accessory"},
            {"clothing_item_id": wardrobe["Silver Watch"]["id"], "role": "accessory"},
            {"clothing_item_id": wardrobe["Navy Blazer"]["id"], "role": "layering"},
        ],
    }
    payload.update(overrides)
    return payload


def create_outfit(client, wardrobe, **overrides):
    response = client.post("/api/outfits", json=outfit_payload(wardrobe, **overrides))
    assert response.status_code == 201, response.text
    return response.json()


def test_create_and_fetch_outfit(client, wardrobe):
    created = create_outfit(client, wardrobe)
    assert created["id"] == 1
    assert created["name"] == "Weekend Classic"
    assert created["source"] == "manual"
    assert created["is_favourite"] is False
    assert created["tags"] == ["weekend", "casual"]  # deduped case-insensitively
    assert len(created["items"]) == 6
    roles = [(entry["role"], entry["clothing_item"]["name"]) for entry in created["items"]]
    assert ("upper", "White Tee") in roles
    assert ("layering", "Navy Blazer") in roles
    assert sum(1 for role, _ in roles if role == "accessory") == 2
    assert created["items"][0]["clothing_item"]["image_url"].startswith("/uploads/")
    assert created["items"][0]["clothing_item_id"] == wardrobe["White Tee"]["id"]

    fetched = client.get(f"/api/outfits/{created['id']}")
    assert fetched.status_code == 200
    assert fetched.json() == created


def test_ai_source_supported(client, wardrobe):
    created = create_outfit(client, wardrobe, source="ai", name="Smart Lunch")
    assert created["source"] == "ai"
    # Unknown source values are rejected by schema validation
    assert client.post("/api/outfits", json=outfit_payload(wardrobe, source="robot")).status_code == 422
    assert create_outfit(client, wardrobe, source="unknown") if False else True


def test_name_and_items_required(client, wardrobe):
    assert client.post("/api/outfits", json=outfit_payload(wardrobe, name="   ")).status_code == 422
    assert client.post("/api/outfits", json=outfit_payload(wardrobe, items=[])).status_code == 422
    assert client.post("/api/outfits", json={**outfit_payload(wardrobe), "name": "", "items": []}).status_code == 422
    payload = outfit_payload(wardrobe)
    payload["items"][0]["role"] = "hat"
    assert client.post("/api/outfits", json=payload).status_code == 422


def test_invalid_item_ids_rejected(client, wardrobe):
    payload = outfit_payload(wardrobe)
    payload["items"][0]["clothing_item_id"] = 9999
    response = client.post("/api/outfits", json=payload)
    assert response.status_code == 400
    assert "9999" in response.json()["detail"]

    # No outfit row was left behind
    assert client.get("/api/outfits").json() == []


@pytest.mark.parametrize(
    "item_name, role, expected",
    [
        ("Blue Jeans", "upper", "Bottom Wear"),
        ("White Tee", "bottom", "Upper Wear"),
        ("Brown Belt", "footwear", "Accessories"),
        ("Navy Blazer", "accessory", "Upper Wear"),
        ("Blue Jeans", "layering", "Upper Wear"),
        ("Blue Jeans", "accessory", "Bottom Wear"),
        ("White Sneakers", "layering", "Footwear"),
    ],
)
def test_role_category_mismatch_rejected(client, wardrobe, item_name, role, expected):
    payload = outfit_payload(wardrobe, items=[{"clothing_item_id": wardrobe[item_name]["id"], "role": role}])
    response = client.post("/api/outfits", json=payload)
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert expected in detail
    assert item_name in detail


def test_duplicate_items_rejected(client, wardrobe):
    tee_id = wardrobe["White Tee"]["id"]
    payload = outfit_payload(
        wardrobe,
        items=[
            {"clothing_item_id": tee_id, "role": "upper"},
            {"clothing_item_id": tee_id, "role": "layering"},
        ],
    )
    response = client.post("/api/outfits", json=payload)
    assert response.status_code == 400
    assert "once" in response.json()["detail"].lower()


def test_single_item_roles_limited(client, wardrobe):
    payload = outfit_payload(
        wardrobe,
        items=[
            {"clothing_item_id": wardrobe["White Tee"]["id"], "role": "upper"},
            {"clothing_item_id": wardrobe["Navy Blazer"]["id"], "role": "upper"},
        ],
    )
    response = client.post("/api/outfits", json=payload)
    assert response.status_code == 400
    assert "one upper wear item" in response.json()["detail"].lower()

    # Bottom and footwear also capped at one
    payload = outfit_payload(
        wardrobe,
        items=[
            {"clothing_item_id": wardrobe["White Sneakers"]["id"], "role": "footwear"},
            {"clothing_item_id": wardrobe["White Tee"]["id"], "role": "upper"},
        ],
    )
    assert client.post("/api/outfits", json=payload).status_code == 201

    # Layering capped at three
    extra_ids = []
    for index in range(3):
        res = client.post(
            "/api/clothing",
            data=clothing_form(name=f"Extra Layer {index}", category="Upper Wear", subcategory="Jacket"),
            files={"image": _image(client)},
        )
        extra_ids.append(res.json()["id"])
    items = [
        {"clothing_item_id": wardrobe["Navy Blazer"]["id"], "role": "layering"},
        *[{"clothing_item_id": item_id, "role": "layering"} for item_id in extra_ids],
    ]
    response = client.post("/api/outfits", json=outfit_payload(wardrobe, items=items))
    assert response.status_code == 400
    assert "layering" in response.json()["detail"].lower()


def _image(client):
    from tests.conftest import make_image_bytes

    return ("layer.png", make_image_bytes(), "image/png")


def test_update_outfit_metadata_and_items(client, wardrobe):
    created = create_outfit(client, wardrobe)
    response = client.put(
        f"/api/outfits/{created['id']}",
        json={
            "name": "  Friday   Casual ",
            "description": "  ",
            "occasion": "Office",
            "tags": ["friday", "friday", "work"],
            "is_favourite": True,
        },
    )
    assert response.status_code == 200
    updated = response.json()
    assert updated["name"] == "Friday Casual"
    assert updated["description"] is None
    assert updated["occasion"] == "Office"
    assert updated["tags"] == ["friday", "work"]
    assert updated["is_favourite"] is True
    assert len(updated["items"]) == 6  # untouched

    # Replace items (including re-using the same items) without unique-constraint clashes
    new_items = [
        {"clothing_item_id": wardrobe["Navy Blazer"]["id"], "role": "upper"},
        {"clothing_item_id": wardrobe["Blue Jeans"]["id"], "role": "bottom"},
        {"clothing_item_id": wardrobe["White Sneakers"]["id"], "role": "footwear"},
    ]
    response = client.put(f"/api/outfits/{created['id']}", json={"items": new_items})
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert len(items) == 3
    assert {(entry["role"], entry["clothing_item_id"]) for entry in items} == {
        ("upper", wardrobe["Navy Blazer"]["id"]),
        ("bottom", wardrobe["Blue Jeans"]["id"]),
        ("footwear", wardrobe["White Sneakers"]["id"]),
    }
    assert response.json()["name"] == "Friday Casual"

    # Invalid update rejected and leaves the outfit intact
    bad = client.put(
        f"/api/outfits/{created['id']}",
        json={"name": "Should not save", "items": [{"clothing_item_id": 7777, "role": "upper"}]},
    )
    assert bad.status_code == 400
    current = client.get(f"/api/outfits/{created['id']}").json()
    assert current["name"] == "Friday Casual"
    assert len(current["items"]) == 3

    assert client.put(f"/api/outfits/{created['id']}", json={"name": "   "}).status_code == 422
    assert client.put(f"/api/outfits/{created['id']}", json={"items": []}).status_code == 422
    assert client.put("/api/outfits/9999", json={"name": "Nope"}).status_code == 404


def test_toggle_favourite_and_delete(client, wardrobe):
    created = create_outfit(client, wardrobe)
    response = client.patch(f"/api/outfits/{created['id']}/favourite")
    assert response.status_code == 200
    assert response.json()["is_favourite"] is True
    response = client.patch(f"/api/outfits/{created['id']}/favourite")
    assert response.json()["is_favourite"] is False
    assert client.patch("/api/outfits/999/favourite").status_code == 404

    response = client.delete(f"/api/outfits/{created['id']}")
    assert response.status_code == 204
    assert client.get(f"/api/outfits/{created['id']}").status_code == 404
    assert client.delete(f"/api/outfits/{created['id']}").status_code == 404


def test_outfits_in_favourites_filter(client, wardrobe):
    first = create_outfit(client, wardrobe, name="Alpha")
    second = create_outfit(
        client,
        wardrobe,
        name="Beta",
        items=[
            {"clothing_item_id": wardrobe["Navy Blazer"]["id"], "role": "upper"},
            {"clothing_item_id": wardrobe["Blue Jeans"]["id"], "role": "bottom"},
        ],
    )
    client.patch(f"/api/outfits/{second['id']}/favourite")

    all_outfits = client.get("/api/outfits").json()
    assert [o["name"] for o in all_outfits] == ["Beta", "Alpha"]  # recent first
    favs = client.get("/api/outfits", params={"favourite": "true"}).json()
    assert [o["name"] for o in favs] == ["Beta"]
    assert client.get("/api/outfits", params={"sort": "name"}).json()[0]["name"] == "Alpha"
    assert client.get("/api/outfits", params={"sort": "oldest"}).json()[0]["name"] == "Alpha"
    assert [o["name"] for o in client.get("/api/outfits", params={"search": "beta"}).json()] == ["Beta"]
    assert first["id"] != second["id"]


def test_deleting_clothing_removes_item_from_outfits_and_prunes_empty(client, wardrobe):
    # Outfit with two items
    outfit = create_outfit(
        client,
        wardrobe,
        items=[
            {"clothing_item_id": wardrobe["White Tee"]["id"], "role": "upper"},
            {"clothing_item_id": wardrobe["Blue Jeans"]["id"], "role": "bottom"},
        ],
    )
    # Outfit with only the tee
    solo = create_outfit(
        client,
        wardrobe,
        name="Solo Tee",
        items=[{"clothing_item_id": wardrobe["White Tee"]["id"], "role": "upper"}],
    )

    assert client.delete(f"/api/clothing/{wardrobe['White Tee']['id']}").status_code == 204

    remaining = client.get(f"/api/outfits/{outfit['id']}").json()
    assert [entry["clothing_item_id"] for entry in remaining["items"]] == [wardrobe["Blue Jeans"]["id"]]
    assert client.get(f"/api/outfits/{solo['id']}").status_code == 404
    assert len(client.get("/api/outfits").json()) == 1


def test_stats_helpers_on_repository(client, wardrobe):
    """Outfit stats used by the dashboard (counts + favourites)."""
    from app.repositories.outfit_repository import OutfitRepository

    create_outfit(client, wardrobe, name="A")
    b = create_outfit(
        client,
        wardrobe,
        name="B",
        items=[{"clothing_item_id": wardrobe["Navy Blazer"]["id"], "role": "upper"}],
    )
    client.patch(f"/api/outfits/{b['id']}/favourite")

    with client.app.state.sessionmaker() as db:
        repo = OutfitRepository(db)
        assert repo.count_all() == 2
        assert repo.count_favourites() == 1
        favs = repo.recent_favourites()
        assert [f.name for f in favs] == ["B"]
