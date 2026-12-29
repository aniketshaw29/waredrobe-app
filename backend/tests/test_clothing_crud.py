from tests.conftest import clothing_form


def create_item(client, image_file, **overrides):
    response = client.post(
        "/api/clothing",
        data=clothing_form(**overrides),
        files={"image": image_file()},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_create_and_fetch_clothing(client, image_file):
    item = create_item(
        client,
        image_file,
        name="White Oxford Shirt",
        category="Upper Wear",
        subcategory="Formal Shirt",
        primary_colour="White",
        secondary_colour="Light Blue",
        pattern="Solid",
        style="Formal",
        fabric="Cotton",
        fit="Slim",
        sleeve_type="Full Sleeve",
        season="All-season",
        brand="Van Heusen",
        purchase_price="1499.50",
        purchase_date="2025-06-15",
        notes="Office staple",
        is_favourite="true",
    )
    assert item["id"] == 1
    assert item["name"] == "White Oxford Shirt"
    assert item["purchase_price"] == 1499.5
    assert item["purchase_date"] == "2025-06-15"
    assert item["is_favourite"] is True
    assert item["image_url"].startswith("/uploads/")

    fetched = client.get(f"/api/clothing/{item['id']}")
    assert fetched.status_code == 200
    assert fetched.json() == item

    # Image is served locally
    assert client.get(item["image_url"]).status_code == 200


def test_create_requires_essentials(client, image_file):
    payload = clothing_form()
    payload.pop("name")
    response = client.post("/api/clothing", data=payload, files={"image": image_file()})
    assert response.status_code == 422

    response = client.post(
        "/api/clothing",
        data=clothing_form(primary_colour=None),
        files={"image": image_file()},
    )
    assert response.status_code == 422

    # Missing image
    response = client.post("/api/clothing", data=clothing_form())
    assert response.status_code == 422


def test_category_and_subcategory_validation(client, image_file):
    response = client.post(
        "/api/clothing",
        data=clothing_form(category="Nonexistent"),
        files={"image": image_file()},
    )
    assert response.status_code == 400

    response = client.post(
        "/api/clothing",
        data=clothing_form(category="Bottom Wear", subcategory="T-Shirt"),
        files={"image": image_file()},
    )
    assert response.status_code == 400


def test_get_missing_item_returns_404(client):
    assert client.get("/api/clothing/999").status_code == 404


def test_update_clothing_partial_and_image_replacement(client, image_file):
    item = create_item(client, image_file)
    old_path = client.app.state.settings.upload_path / item["image_path"]
    assert old_path.exists()

    response = client.put(
        f"/api/clothing/{item['id']}",
        json={"name": "Renamed Tee", "primary_colour": "Black", "purchase_price": 799, "is_favourite": True},
    )
    assert response.status_code == 200
    updated = response.json()
    assert updated["name"] == "Renamed Tee"
    assert updated["primary_colour"] == "Black"
    assert updated["purchase_price"] == 799.0
    assert updated["is_favourite"] is True
    assert updated["subcategory"] == "T-Shirt"  # untouched fields remain

    # Changing category without subcategory clears the old subcategory
    response = client.put(f"/api/clothing/{item['id']}", json={"category": "Bottom Wear"})
    assert response.status_code == 200
    assert response.json()["subcategory"] is None

    # Invalid subcategory for the new category is rejected
    response = client.put(
        f"/api/clothing/{item['id']}", json={"category": "Bottom Wear", "subcategory": "T-Shirt"}
    )
    assert response.status_code == 400

    # Replace image -> old file removed, new file exists
    from tests.conftest import make_image_bytes

    new_bytes = make_image_bytes((200, 30, 30), (120, 100))
    response = client.put(
        f"/api/clothing/{item['id']}/image",
        files={"image": ("new.png", new_bytes, "image/png")},
    )
    assert response.status_code == 200
    new_item = response.json()
    assert new_item["image_path"] != item["image_path"]
    assert not old_path.exists()
    assert (client.app.state.settings.upload_path / new_item["image_path"]).exists()

    assert client.put("/api/clothing/9999", json={"name": "x"}).status_code == 404


def test_toggle_favourite(client, image_file):
    item = create_item(client, image_file)
    assert item["is_favourite"] is False
    response = client.patch(f"/api/clothing/{item['id']}/favourite")
    assert response.status_code == 200
    assert response.json()["is_favourite"] is True
    response = client.patch(f"/api/clothing/{item['id']}/favourite")
    assert response.json()["is_favourite"] is False
    assert client.patch("/api/clothing/999/favourite").status_code == 404


def test_delete_clothing_removes_file(client, image_file):
    item = create_item(client, image_file)
    path = client.app.state.settings.upload_path / item["image_path"]
    assert path.exists()

    response = client.delete(f"/api/clothing/{item['id']}")
    assert response.status_code == 204
    assert not path.exists()
    assert client.get(f"/api/clothing/{item['id']}").status_code == 404
    assert client.delete(f"/api/clothing/{item['id']}").status_code == 404


def test_filter_search_sort_and_options(client, image_file):
    create_item(client, image_file, name="White Tee", category="Upper Wear", subcategory="T-Shirt", primary_colour="White", style="Casual", season="Summer", brand="H&M")
    create_item(client, image_file, name="Blue Jeans", category="Bottom Wear", subcategory="Jeans", primary_colour="Blue", secondary_colour="White", style="Casual", season="All-season", brand="Levis")
    create_item(client, image_file, name="Black Blazer", category="Upper Wear", subcategory="Blazer", primary_colour="Black", style="Formal", season="Winter", brand="Zara", is_favourite="true")
    create_item(client, image_file, name="White Sneakers", category="Footwear", subcategory="Sneakers", primary_colour="White", style="Sporty", season="All-season", brand="Nike")

    def names(**params):
        response = client.get("/api/clothing", params=params)
        assert response.status_code == 200
        return [item["name"] for item in response.json()]

    assert len(names()) == 4
    assert names(search="jeans") == ["Blue Jeans"]
    assert names(search="zara") == ["Black Blazer"]
    assert set(names(category="Upper Wear")) == {"White Tee", "Black Blazer"}
    assert names(category="Upper Wear", subcategory="Blazer") == ["Black Blazer"]
    # Colour filter checks primary and secondary colours
    assert set(names(colour="White")) == {"White Tee", "Blue Jeans", "White Sneakers"}
    assert names(style="Formal") == ["Black Blazer"]
    assert names(season="Winter") == ["Black Blazer"]
    assert names(brand="Nike") == ["White Sneakers"]
    assert names(favourites="true") == ["Black Blazer"]

    assert names(sort="name") == ["Black Blazer", "Blue Jeans", "White Sneakers", "White Tee"]
    assert names(sort="recent")[0] == "White Sneakers"
    assert names(sort="oldest")[0] == "White Tee"
    assert names(sort="category") == ["Blue Jeans", "White Sneakers", "Black Blazer", "White Tee"]

    options = client.get("/api/clothing/filter-options").json()
    assert options["categories"] == ["Upper Wear", "Bottom Wear", "Footwear", "Accessories"]
    assert set(options["colours"]) == {"White", "Blue", "Black"}
    assert set(options["styles"]) == {"Casual", "Formal", "Sporty"}
    assert set(options["seasons"]) == {"Summer", "All-season", "Winter"}
    assert set(options["brands"]) == {"H&M", "Levis", "Zara", "Nike"}
