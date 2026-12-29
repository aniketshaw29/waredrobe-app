from __future__ import annotations

from app.ai.outfit_recommender import OutfitRecommender, format_wardrobe_lines
from app.ai.recommendation_validator import validate_recommendations, validate_single_outfit, InvalidRecommendation
from app.ai.schemas import OutfitRecommendationAI, OutfitRecommendationBatchAI
from app.api.deps import get_gemini_client
from app.models import ClothingItem
from app.schemas.weather import WeatherContext
from app.services.weather_service import WeatherService
from tests.conftest import clothing_form

import pytest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def make_item(item_id: int, name: str, category: str, subcategory: str, colour: str = "Black") -> ClothingItem:
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    return ClothingItem(
        id=item_id,
        name=name,
        category=category,
        subcategory=subcategory,
        primary_colour=colour,
        pattern="Solid",
        style="Casual",
        season="All-season",
        image_path=f"2026/12/{item_id}.jpg",
        is_favourite=False,
        created_at=now,
        updated_at=now,
    )


def standard_wardrobe() -> dict[int, ClothingItem]:
    return {
        1: make_item(1, "White Tee", "Upper Wear", "T-Shirt", "White"),
        2: make_item(2, "Blue Jeans", "Bottom Wear", "Jeans", "Blue"),
        3: make_item(3, "White Sneakers", "Footwear", "Sneakers", "White"),
        4: make_item(4, "Brown Belt", "Accessories", "Belt", "Brown"),
        5: make_item(5, "Navy Blazer", "Upper Wear", "Blazer", "Navy"),
        6: make_item(6, "Black Watch", "Accessories", "Watch", "Black"),
        7: make_item(7, "Grey Hoodie", "Upper Wear", "Hoodie", "Grey"),
        8: make_item(8, "Black Formal Shoes", "Footwear", "Formal Shoes", "Black"),
    }


def raw_outfit(**overrides) -> OutfitRecommendationAI:
    defaults = dict(
        name="Weekend Classic",
        upper_item_id=1,
        bottom_item_id=2,
        footwear_item_id=3,
        accessory_item_ids=[4],
        layering_item_ids=[],
        why_it_works="Clean basics that always work.",
        colour_coordination="White and blue with a brown accent.",
        occasion_suitability="Perfect for a casual outing.",
        weather_suitability="Breathable for mild weather.",
        styling_tips=["Roll the sleeves", "Keep the tee untucked"],
        rating=8.4,
    )
    defaults.update(overrides)
    return OutfitRecommendationAI(**defaults)


class FakeAI:
    def __init__(self, response):
        self.response = response
        self.calls = []

    def generate_structured(self, *, prompt, schema, image=None, mime_type=None):
        self.calls.append({"prompt": prompt, "schema": schema, "image": image})
        if isinstance(self.response, Exception):
            raise self.response
        return self.response


def build_wardrobe(client, image_file):
    """Create a full wardrobe via the API and return the created items."""
    specs = [
        ("White Tee", "Upper Wear", "T-Shirt", "White"),
        ("Blue Jeans", "Bottom Wear", "Jeans", "Blue"),
        ("White Sneakers", "Footwear", "Sneakers", "White"),
        ("Brown Belt", "Accessories", "Belt", "Brown"),
        ("Navy Blazer", "Upper Wear", "Blazer", "Navy"),
        ("Black Formal Shoes", "Footwear", "Formal Shoes", "Black"),
    ]
    items = []
    for name, category, subcategory, colour in specs:
        response = client.post(
            "/api/clothing",
            data=clothing_form(name=name, category=category, subcategory=subcategory, primary_colour=colour),
            files={"image": image_file()},
        )
        assert response.status_code == 201, response.text
        items.append(response.json())
    return items


def three_outfit_batch(ids) -> OutfitRecommendationBatchAI:
    upper1, bottom1, footwear1, accessory1, upper2, footwear2 = ids
    return OutfitRecommendationBatchAI(
        outfits=[
            raw_outfit(
                name="Smart Lunch",
                upper_item_id=upper2,
                bottom_item_id=bottom1,
                footwear_item_id=footwear2,
                accessory_item_ids=[accessory1],
                layering_item_ids=[],
                rating=9.1,
            ),
            raw_outfit(
                name="Weekend Classic",
                upper_item_id=upper1,
                bottom_item_id=bottom1,
                footwear_item_id=footwear1,
                accessory_item_ids=[accessory1],
                rating=8.2,
            ),
            raw_outfit(
                name="Casual Ease",
                upper_item_id=upper2,
                bottom_item_id=bottom1,
                footwear_item_id=footwear1,
                accessory_item_ids=[],
                layering_item_ids=[],  # same as outfit 2? no: upper differs
                rating=7.7,
            ),
        ]
    )


# ---------------------------------------------------------------------------
# Validator
# ---------------------------------------------------------------------------
def test_validator_accepts_valid_outfit_and_resolves_roles():
    wardrobe = standard_wardrobe()
    outfit = validate_single_outfit(raw_outfit(layering_item_ids=[5], accessory_item_ids=[4, 6]), wardrobe, 0)
    assert outfit.name == "Weekend Classic"
    assert outfit.upper.id == 1
    assert outfit.bottom.id == 2
    assert outfit.footwear.id == 3
    assert [a.id for a in outfit.accessories] == [4, 6]
    assert [l.id for l in outfit.layering] == [5]
    assert [i.id for i in outfit.all_items] == [1, 2, 3, 4, 6, 5]
    assert outfit.rating == 8.4
    assert outfit.styling_tips == ["Roll the sleeves", "Keep the tee untucked"]
    assert outfit.upper.image_url == "/uploads/2026/12/1.jpg"


@pytest.mark.parametrize(
    "overrides",
    [
        {"upper_item_id": 9999},  # unknown id
        {"bottom_item_id": 9999},
        {"footwear_item_id": 9999},
        {"accessory_item_ids": [9999]},
        {"layering_item_ids": [9999]},
        {"upper_item_id": 2},  # jeans as upper wear
        {"bottom_item_id": 1},  # tee as bottom wear
        {"footwear_item_id": 4},  # belt as footwear
        {"accessory_item_ids": [5]},  # blazer as accessory
        {"layering_item_ids": [1]},  # tee as layering
        {"layering_item_ids": [2]},  # jeans as layering
        {"upper_item_id": 0},  # missing required upper
        {"bottom_item_id": 0},
        {"footwear_item_id": 0},
        {"accessory_item_ids": [1]},  # duplicate with upper
        {"layering_item_ids": [1]},  # duplicate with upper
        {"accessory_item_ids": [4, 4]},  # duplicated accessory
    ],
)
def test_validator_rejects_invalid_outfits(overrides):
    wardrobe = standard_wardrobe()
    with pytest.raises(InvalidRecommendation):
        validate_single_outfit(raw_outfit(**overrides), wardrobe, 0)


def test_validator_clamps_rating_and_defaults_text():
    wardrobe = standard_wardrobe()
    outfit = validate_single_outfit(
        raw_outfit(rating=14.7, name="  ", why_it_works="", styling_tips=["  ", "", "Tuck it"]), wardrobe, 2
    )
    assert outfit.rating == 10.0
    assert outfit.name == "Look 3"
    assert outfit.why_it_works  # default provided
    assert outfit.styling_tips == ["Tuck it"]

    low = validate_single_outfit(raw_outfit(rating=-3), wardrobe, 0)
    assert low.rating == 5.0


def test_validator_rejects_duplicates_unknown_and_honours_limit():
    wardrobe = standard_wardrobe()
    batch = OutfitRecommendationBatchAI(
        outfits=[
            raw_outfit(name="A", upper_item_id=1, bottom_item_id=2, footwear_item_id=3, accessory_item_ids=[]),
            raw_outfit(name="A duplicate", upper_item_id=1, bottom_item_id=2, footwear_item_id=3, accessory_item_ids=[]),
            raw_outfit(name="Invalid id", upper_item_id=777, bottom_item_id=2, footwear_item_id=3, accessory_item_ids=[]),
            raw_outfit(name="B", upper_item_id=5, bottom_item_id=2, footwear_item_id=8, accessory_item_ids=[6]),
            raw_outfit(name="C", upper_item_id=7, bottom_item_id=2, footwear_item_id=3, accessory_item_ids=[]),
        ]
    )
    outfits, rejected = validate_recommendations(batch, wardrobe, max_count=2)
    assert [o.name for o in outfits] == ["A", "B"]
    # duplicate + invalid id counted as rejected before the cap was hit
    assert rejected == 2


def test_validator_limits_accessories_and_layering():
    wardrobe = standard_wardrobe()
    wardrobe[9] = make_item(9, "Cap", "Accessories", "Cap")
    outfit = validate_single_outfit(
        raw_outfit(accessory_item_ids=[4, 6, 9], layering_item_ids=[5, 7]), wardrobe, 0
    )
    assert len(outfit.accessories) == 3
    assert len(outfit.layering) == 2


# ---------------------------------------------------------------------------
# Prompt building
# ---------------------------------------------------------------------------
def test_recommender_prompt_contains_wardrobe_and_context():
    wardrobe = list(standard_wardrobe().values())
    fake = FakeAI(OutfitRecommendationBatchAI())
    weather = WeatherContext(source="auto", summary="Light rain, 22°C", is_rainy=True, temperature_c=22)
    recommender = OutfitRecommender(fake)
    recommender.generate(
        wardrobe=wardrobe,
        occasion="Office",
        group_type="Colleagues",
        dress_preference="Smart casual",
        location="Bengaluru",
        weather=weather,
        instructions="Avoid bright colours",
        count=4,
        exclude_names=["Weekend Classic"],
    )
    call = fake.calls[0]
    assert call["schema"] is OutfitRecommendationBatchAI
    assert call["image"] is None
    prompt = call["prompt"]
    assert "Office" in prompt
    assert "Colleagues" in prompt
    assert "Smart casual" in prompt
    assert "Bengaluru" in prompt
    assert "Light rain, 22°C" in prompt
    assert "rain likely" in prompt
    assert "Avoid bright colours" in prompt
    assert "Weekend Classic" in prompt
    assert "Number of outfits required: 4" in prompt
    assert "1 | White Tee | Upper Wear | T-Shirt | White" in prompt
    assert "5 | Navy Blazer | Upper Wear | Blazer | Navy" in prompt
    assert "{{" not in prompt


def test_format_wardrobe_lines_marks_favourites():
    item = make_item(2, "Blue Jeans", "Bottom Wear", "Jeans", "Blue")
    item.is_favourite = True
    lines = format_wardrobe_lines([item])
    assert lines == "2 | Blue Jeans | Bottom Wear | Jeans | Blue | Solid | Casual | All-season | - | - | - | FAVOURITE"


# ---------------------------------------------------------------------------
# Recommendation API
# ---------------------------------------------------------------------------
def _request(**overrides):
    payload = {
        "occasion": "Casual outing",
        "location": "Bengaluru",
        "weather_mode": "manual",
        "manual_weather": "28°C, humid with light breeze",
        "group_type": "Friends",
        "dress_preference": "Casual",
        "additional_instructions": "I want something comfortable",
        "count": 3,
    }
    payload.update(overrides)
    return payload


def test_recommendations_require_gemini_key(client, image_file):
    build_wardrobe(client, image_file)
    response = client.post("/api/recommendations", json=_request())
    assert response.status_code == 503
    assert "Gemini API key" in response.json()["detail"]


def test_recommendations_validate_wardrobe_state(app, client, image_file):
    fake = FakeAI(OutfitRecommendationBatchAI())
    app.dependency_overrides[get_gemini_client] = lambda: fake

    # Empty wardrobe
    response = client.post("/api/recommendations", json=_request())
    assert response.status_code == 400
    assert "empty" in response.json()["detail"].lower()

    # Missing Footwear (only upper + bottom)
    for name, cat, sub, colour in [("Tee", "Upper Wear", "T-Shirt", "White"), ("Jeans", "Bottom Wear", "Jeans", "Blue")]:
        client.post("/api/clothing", data=clothing_form(name=name, category=cat, subcategory=sub, primary_colour=colour), files={"image": image_file()})
    response = client.post("/api/recommendations", json=_request())
    assert response.status_code == 400
    assert "Footwear" in response.json()["detail"]
    assert fake.calls == []


def test_recommendation_validation_errors(app, client, image_file):
    app.dependency_overrides[get_gemini_client] = lambda: FakeAI(OutfitRecommendationBatchAI())
    build_wardrobe(client, image_file)

    assert client.post("/api/recommendations", json=_request(count=2)).status_code == 422
    assert client.post("/api/recommendations", json=_request(count=6)).status_code == 422
    assert client.post("/api/recommendations", json=_request(dress_preference="Boho")).status_code == 400

    res = client.post(
        "/api/recommendations",
        json=_request(occasion="Custom occasion", custom_occasion=None),
    )
    assert res.status_code == 400
    assert "custom occasion" in res.json()["detail"].lower()

    res = client.post(
        "/api/recommendations",
        json=_request(group_type="Custom group", custom_group=""),
    )
    assert res.status_code == 400


def test_generate_recommendations_happy_path_and_history(app, client, image_file):
    items = build_wardrobe(client, image_file)
    ids = [item["id"] for item in items]
    fake = FakeAI(three_outfit_batch(ids))
    app.dependency_overrides[get_gemini_client] = lambda: fake

    response = client.post("/api/recommendations", json=_request())
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["occasion"] == "Casual outing"
    assert body["location"] == "Bengaluru"
    assert body["weather"]["source"] == "manual"
    assert body["weather"]["temperature_c"] == 28.0
    assert bool(body["weather"]["is_rainy"]) is False
    assert len(body["outfits"]) == 3
    assert body["rejected_count"] == 0
    first = body["outfits"][0]
    assert first["name"] == "Smart Lunch"
    assert first["upper"]["name"] == "Navy Blazer"
    assert first["footwear"]["name"] == "Black Formal Shoes"
    assert first["upper"]["image_url"].startswith("/uploads/")
    assert first["rating"] == 9.1
    assert first["why_it_works"]
    assert len(first["all_items"]) >= 3
    assert body["history_id"]

    # The prompt only contained metadata, structured JSON requested
    call = fake.calls[0]
    assert call["schema"] is OutfitRecommendationBatchAI
    assert call["image"] is None
    assert "I want something comfortable" in call["prompt"]
    assert "Casual outing" in call["prompt"]
    assert "28°C, humid with light breeze" in call["prompt"]

    # History persisted and retrievable
    history = client.get("/api/recommendations/history").json()
    assert len(history) == 1
    entry = history[0]
    assert entry["occasion"] == "Casual outing"
    assert entry["group_type"] == "Friends"
    assert entry["weather_context"]["summary"] == "28°C, humid with light breeze"
    assert len(entry["recommendation_json"]["outfits"]) == 3
    assert "Casual" in entry["user_preferences"]
    assert client.get(f"/api/recommendations/history/{entry['id']}").status_code == 200
    assert client.get("/api/recommendations/history/9999").status_code == 404


def test_invalid_ai_item_ids_are_rejected_gracefully(app, client, image_file):
    items = build_wardrobe(client, image_file)
    ids = [item["id"] for item in items]
    batch = three_outfit_batch(ids)
    # Corrupt two of the three outfits with nonexistent ids
    batch.outfits[1].upper_item_id = 9999
    batch.outfits[2].accessory_item_ids = [12345]
    app.dependency_overrides[get_gemini_client] = lambda: FakeAI(batch)

    response = client.post("/api/recommendations", json=_request())
    assert response.status_code == 200
    body = response.json()
    assert len(body["outfits"]) == 1
    assert body["outfits"][0]["name"] == "Smart Lunch"
    assert body["rejected_count"] == 2


def test_all_invalid_ai_outfits_returns_502(app, client, image_file):
    build_wardrobe(client, image_file)
    batch = OutfitRecommendationBatchAI(outfits=[raw_outfit(upper_item_id=424242)])
    app.dependency_overrides[get_gemini_client] = lambda: FakeAI(batch)
    response = client.post("/api/recommendations", json=_request())
    assert response.status_code == 502
    assert "valid outfit" in response.json()["detail"].lower()


def test_custom_occasion_and_group_and_exclude_names(app, client, image_file):
    items = build_wardrobe(client, image_file)
    ids = [item["id"] for item in items]
    fake = FakeAI(three_outfit_batch(ids))
    app.dependency_overrides[get_gemini_client] = lambda: fake

    response = client.post(
        "/api/recommendations",
        json=_request(
            occasion="Custom occasion",
            custom_occasion="Rooftop anniversary dinner",
            group_type="Custom group",
            custom_group="Close friends and cousins",
            count=5,
            exclude_outfit_names=["Weekend Classic", "Smart Lunch"],
        ),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["occasion"] == "Rooftop anniversary dinner"
    prompt = fake.calls[0]["prompt"]
    assert "Rooftop anniversary dinner" in prompt
    assert "Close friends and cousins" in prompt
    assert "Weekend Classic" in prompt
    assert "Number of outfits required: 5" in prompt
    entry = client.get("/api/recommendations/history").json()[0]
    assert entry["occasion"] == "Rooftop anniversary dinner"
    assert entry["group_type"] == "Close friends and cousins"


def test_auto_weather_is_passed_to_prompt(app, client, image_file, monkeypatch):
    from app.schemas.weather import WeatherContext, WeatherResponse

    items = build_wardrobe(client, image_file)
    ids = [item["id"] for item in items]
    fake = FakeAI(three_outfit_batch(ids))
    app.dependency_overrides[get_gemini_client] = lambda: fake

    def fake_weather(self, location):
        return WeatherResponse(
            available=True,
            weather=WeatherContext(
                source="auto",
                location="Bengaluru, Karnataka, India",
                temperature_c=31,
                feels_like_c=35,
                humidity=70,
                wind_kph=8,
                precipitation_mm=0,
                condition="Partly cloudy",
                summary="Partly cloudy, 31°C (feels like 35°C), humidity 70%, wind 8 km/h",
                is_rainy=False,
            ),
        )

    monkeypatch.setattr(WeatherService, "get_weather", fake_weather)
    response = client.post(
        "/api/recommendations",
        json=_request(weather_mode="auto", manual_weather=None),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["weather"]["source"] == "auto"
    assert body["weather"]["temperature_c"] == 31.0
    prompt = fake.calls[0]["prompt"]
    assert "Partly cloudy, 31°C" in prompt
    assert "humidity 70%" in prompt


def test_auto_weather_unavailable_still_generates(app, client, image_file, monkeypatch):
    from app.schemas.weather import WeatherContext, WeatherResponse

    items = build_wardrobe(client, image_file)
    ids = [item["id"] for item in items]
    fake = FakeAI(three_outfit_batch(ids))
    app.dependency_overrides[get_gemini_client] = lambda: fake

    def fake_weather(self, location):
        return WeatherResponse(
            available=False,
            weather=WeatherContext(source="auto", location=location, summary="Live weather is unavailable right now."),
            message="Live weather is unavailable right now. Generate outfits anyway, or enter the weather manually.",
        )

    monkeypatch.setattr(WeatherService, "get_weather", fake_weather)
    response = client.post("/api/recommendations", json=_request(weather_mode="auto", manual_weather=None))
    assert response.status_code == 200
    body = response.json()
    assert body["weather"]["source"] == "none"
    assert "unavailable" in body["message"].lower()
    assert len(body["outfits"]) == 3


def test_parse_manual_weather():
    from app.services.recommendation_service import parse_manual_weather

    hot = parse_manual_weather("Very hot, 32 degrees, sunny", "Delhi")
    assert hot.temperature_c == 32.0
    assert hot.is_rainy is False
    assert hot.source == "manual"

    f = parse_manual_weather("86°F and rainy", None)
    assert round(f.temperature_c) == 30
    assert f.is_rainy is True

    cold = parse_manual_weather("Chilly and windy", "Shimla")
    assert cold.temperature_c is None
    assert cold.summary == "Chilly and windy"

    empty = parse_manual_weather("", None)
    assert empty.summary.startswith("No weather details")

    plain_c = parse_manual_weather("18C with drizzle", None)
    assert plain_c.temperature_c == 18.0
    assert plain_c.is_rainy is True
