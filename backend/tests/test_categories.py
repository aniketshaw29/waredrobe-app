from tests.conftest import clothing_form


def test_default_category_tree_is_seeded(client):
    response = client.get("/api/categories")
    assert response.status_code == 200
    tree = response.json()
    names = {c["name"]: [s["name"] for s in c["children"]] for c in tree}
    assert list(names) == ["Upper Wear", "Bottom Wear", "Footwear", "Accessories"]
    assert "T-Shirt" in names["Upper Wear"]
    assert "Other accessories" in names["Accessories"]
    assert all(not c["is_custom"] for c in tree)


def test_create_custom_category_and_subcategory(client):
    response = client.post("/api/categories", json={"name": "Ethnic Wear"})
    assert response.status_code == 201
    category = response.json()
    assert category["name"] == "Ethnic Wear"
    assert category["is_custom"] is True
    assert category["parent_id"] is None

    sub = client.post(f"/api/categories/{category['id']}/subcategories", json={"name": "Kurta"})
    assert sub.status_code == 201
    assert sub.json()["parent_id"] == category["id"]

    tree = client.get("/api/categories").json()
    ethnic = next(c for c in tree if c["name"] == "Ethnic Wear")
    assert [s["name"] for s in ethnic["children"]] == ["Kurta"]


def test_duplicate_category_and_subcategory_rejected(client):
    assert client.post("/api/categories", json={"name": "Upper Wear"}).status_code == 409
    assert client.post("/api/categories", json={"name": "upper wear"}).status_code == 409

    tree = client.get("/api/categories").json()
    upper = next(c for c in tree if c["name"] == "Upper Wear")
    assert client.post(f"/api/categories/{upper['id']}/subcategories", json={"name": "T-Shirt"}).status_code == 409


def test_empty_category_name_rejected(client):
    assert client.post("/api/categories", json={"name": "   "}).status_code == 422
    assert client.post("/api/categories", json={"name": ""}).status_code == 422


def test_subcategory_requires_main_category(client):
    tree = client.get("/api/categories").json()
    upper = next(c for c in tree if c["name"] == "Upper Wear")
    tshirt = next(c for c in upper["children"] if c["name"] == "T-Shirt")
    assert client.post(f"/api/categories/{tshirt['id']}/subcategories", json={"name": "Crop"}).status_code == 400
    assert client.post("/api/categories/9999/subcategories", json={"name": "Crop"}).status_code == 404


def test_custom_category_can_be_created_under_and_deleted(client, image_file):
    category = client.post("/api/categories", json={"name": "Ethnic Wear"}).json()
    sub = client.post(f"/api/categories/{category['id']}/subcategories", json={"name": "Kurta"}).json()

    # Used by an item -> cannot delete
    created = client.post(
        "/api/clothing",
        data=clothing_form(name="Silk Kurta", category="Ethnic Wear", subcategory="Kurta", primary_colour="Blue"),
        files={"image": image_file()},
    )
    assert created.status_code == 201, created.text

    assert client.delete(f"/api/categories/{sub['id']}").status_code == 409
    assert client.delete(f"/api/categories/{category['id']}").status_code == 409

    client.delete(f"/api/clothing/{created.json()['id']}")
    assert client.delete(f"/api/categories/{category['id']}").status_code == 204
    tree = client.get("/api/categories").json()
    assert all(c["name"] != "Ethnic Wear" for c in tree)


def test_builtin_categories_cannot_be_deleted(client):
    tree = client.get("/api/categories").json()
    upper = next(c for c in tree if c["name"] == "Upper Wear")
    assert client.delete(f"/api/categories/{upper['id']}").status_code == 400
    tshirt = next(c for c in upper["children"] if c["name"] == "T-Shirt")
    assert client.delete(f"/api/categories/{tshirt['id']}").status_code == 400
