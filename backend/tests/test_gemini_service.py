from __future__ import annotations

from types import SimpleNamespace

import pytest
from google.genai import errors as genai_errors

from app.ai.compatibility import OutfitCompatibilityService
from app.ai.gemini_client import GeminiClient
from app.ai.image_analysis import ImageAnalysisService
from app.ai.schemas import (
    ClothingAnalysisAI,
    CompatibilityAI,
    StylingAdviceAI,
)
from app.ai.styling_advice import StylingAdviceService
from app.api.deps import get_gemini_client
from app.core.exceptions import AIProviderError, AIRateLimitError
from app.models import ClothingItem
from app.prompts import load_prompt, render_prompt
from tests.conftest import clothing_form


class FakeModels:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.calls = []

    def generate_content(self, *, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return SimpleNamespace(text=outcome)


class FakeSDK:
    def __init__(self, outcomes):
        self.models = FakeModels(outcomes)


def make_client(outcomes, **kwargs):
    sdk = FakeSDK(outcomes)
    sleeps: list[float] = []
    client = GeminiClient(
        api_key="test-key",
        model="gemini-2.5-flash",
        sdk_client=sdk,
        backoff_seconds=1.0,
        sleep=sleeps.append,
        **kwargs,
    )
    return client, sdk, sleeps


def api_error(code: int) -> genai_errors.APIError:
    return genai_errors.APIError(code, {"error": {"message": "test"}})


# ---------------------------------------------------------------------------
# Gemini client
# ---------------------------------------------------------------------------
def test_generate_structured_parses_json_and_strips_code_fence():
    json_text = '```json\n{"category": "Upper Wear", "suggested_name": "Blue Shirt"}\n```'
    client, sdk, _ = make_client([json_text])
    result = client.generate_structured(prompt="hello", schema=ClothingAnalysisAI)
    assert isinstance(result, ClothingAnalysisAI)
    assert result.category == "Upper Wear"
    assert result.suggested_name == "Blue Shirt"
    call = sdk.models.calls[0]
    assert call["model"] == "gemini-2.5-flash"
    assert call["config"].response_mime_type == "application/json"


def test_generate_structured_sends_image_part_when_given():
    client, sdk, _ = make_client(['{"category": "Footwear"}'])
    client.generate_structured(prompt="look", schema=ClothingAnalysisAI, image=b"123", mime_type="image/png")
    contents = sdk.models.calls[0]["contents"]
    assert contents[0] == "look"
    assert len(contents) == 2


def test_retries_on_rate_limit_then_succeeds():
    client, sdk, sleeps = make_client([api_error(429), '{"category": "Footwear"}'])
    result = client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert result.category == "Footwear"
    assert len(sdk.models.calls) == 2
    assert sleeps == [1.0]


def test_retries_on_server_error_with_exponential_backoff():
    client, sdk, sleeps = make_client([api_error(503), api_error(502), '{"category": "Accessories"}'])
    result = client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert result.category == "Accessories"
    assert sleeps == [1.0, 2.0]


def test_rate_limit_exhaustion_raises_rate_limit_error():
    client, _sdk, sleeps = make_client([api_error(429), api_error(429), api_error(429)], max_retries=2)
    with pytest.raises(AIRateLimitError) as exc_info:
        client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert "rate limit" in str(exc_info.value).lower()
    assert sleeps == [1.0, 2.0]


def test_auth_error_is_not_retried():
    client, sdk, sleeps = make_client([api_error(401), '{"category": "Upper Wear"}'])
    with pytest.raises(AIProviderError) as exc_info:
        client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert "API key" in str(exc_info.value)
    assert len(sdk.models.calls) == 1
    assert sleeps == []


def test_bad_request_error_not_retried():
    client, sdk, _ = make_client([api_error(400)])
    with pytest.raises(AIProviderError):
        client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert len(sdk.models.calls) == 1


def test_invalid_json_raises_provider_error():
    client, _, _ = make_client(["this is not json"])
    with pytest.raises(AIProviderError) as exc_info:
        client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert "unreadable" in str(exc_info.value).lower()


def test_schema_mismatch_raises_provider_error():
    client, _, _ = make_client(['{"score": "not-a-number", "improvements": "oops"}'])
    with pytest.raises(AIProviderError) as exc_info:
        client.generate_structured(prompt="x", schema=CompatibilityAI)
    assert "unexpected response format" in str(exc_info.value).lower()


def test_non_object_json_payload_is_rejected():
    client, _, _ = make_client(["[1, 2, 3]"])
    with pytest.raises(AIProviderError):
        client.generate_structured(prompt="x", schema=ClothingAnalysisAI)


def test_empty_response_raises_provider_error():
    client, _, _ = make_client(["   "])
    with pytest.raises(AIProviderError):
        client.generate_structured(prompt="x", schema=ClothingAnalysisAI)


def test_network_error_retries():
    client, sdk, _ = make_client([TimeoutError("slow"), '{"category": "Upper Wear"}'])
    result = client.generate_structured(prompt="x", schema=ClothingAnalysisAI)
    assert result.category == "Upper Wear"
    assert len(sdk.models.calls) == 2


# ---------------------------------------------------------------------------
# Prompt templates
# ---------------------------------------------------------------------------
def test_prompt_templates_exist_and_render():
    for name in ["image_analysis", "compatibility", "styling_advice", "outfit_recommendation"]:
        text = load_prompt(name)
        assert text
    rendered = render_prompt("compatibility", outfit_json="[]", occasion="Office")
    assert "{{" not in rendered
    assert "Office" in rendered and "[]" in rendered


# ---------------------------------------------------------------------------
# Image analysis sanitisation
# ---------------------------------------------------------------------------
TAXONOMY = {
    "Upper Wear": ["T-Shirt", "Formal Shirt", "Jacket"],
    "Footwear": ["Sneakers"],
}


def test_image_analysis_sanitizes_ai_output():
    raw = ClothingAnalysisAI(
        category="upper wear",  # case-insensitive match
        subcategory="formal shirt",
        primary_colour="navy",
        secondary_colour="neon green",  # not in canonical list
        pattern="striped",
        style="smart casual",
        fabric="Cotton poplin",
        fit="slim",
        sleeve_type="full sleeve",
        suggested_name="  Navy   Formal Shirt ",
        notes="  Visible button cuff. ",
    )
    result = ImageAnalysisService.sanitize(raw, TAXONOMY)
    assert result.category == "Upper Wear"
    assert result.subcategory == "Formal Shirt"
    assert result.primary_colour == "Navy"
    assert result.secondary_colour is None
    assert result.pattern == "Striped"
    assert result.style == "Smart Casual"
    assert result.fabric == "Cotton poplin"
    assert result.fit == "Slim"
    assert result.sleeve_type == "Full Sleeve"
    assert result.suggested_name == "Navy Formal Shirt"
    assert result.notes == "Visible button cuff."


def test_image_analysis_rejects_inconsistent_or_uncertain_values():
    raw = ClothingAnalysisAI(
        category="Upper Wear",
        subcategory="Sneakers",  # belongs to Footwear, not Upper Wear
        primary_colour="",
        secondary_colour="Glitter",
        pattern="unknown",
        style="Boho",  # not a known style
        fabric="a very long sentence that is clearly not a fabric name at all",
        fit="Baggy",
        sleeve_type="Invisible",
    )
    result = ImageAnalysisService.sanitize(raw, TAXONOMY)
    assert result.category == "Upper Wear"
    assert result.subcategory is None
    assert result.primary_colour is None
    assert result.secondary_colour is None
    assert result.pattern is None
    assert result.style is None
    assert result.fabric is None
    assert result.fit is None
    assert result.sleeve_type is None
    assert result.suggested_name is None


def test_image_analysis_unknown_category_clears_subcategory():
    raw = ClothingAnalysisAI(category="Spacesuits", subcategory="Helmet", primary_colour="White")
    result = ImageAnalysisService.sanitize(raw, TAXONOMY)
    assert result.category is None
    assert result.subcategory is None
    assert result.primary_colour == "White"


# ---------------------------------------------------------------------------
# Compatibility & styling services
# ---------------------------------------------------------------------------
def make_item(**overrides) -> ClothingItem:
    defaults = dict(
        id=1,
        name="White Tee",
        category="Upper Wear",
        subcategory="T-Shirt",
        primary_colour="White",
        secondary_colour=None,
        pattern="Solid",
        style="Casual",
        fabric="Cotton",
        fit="Regular",
        sleeve_type="Half Sleeve",
        season="All-season",
        brand=None,
        notes=None,
        is_favourite=False,
        image_path="2026/12/a.jpg",
    )
    defaults.update(overrides)
    return ClothingItem(**defaults)


class FakeAI:
    def __init__(self, response):
        self.response = response
        self.calls = []

    def generate_structured(self, *, prompt, schema, image=None, mime_type=None):
        self.calls.append({"prompt": prompt, "schema": schema, "image": image, "mime_type": mime_type})
        if isinstance(self.response, Exception):
            raise self.response
        return self.response


def test_compatibility_service_clamps_score_and_cleans_tips():
    fake = FakeAI(
        CompatibilityAI(
            score=12.345,
            verdict="  Sharp and cohesive. ",
            colour_analysis="Navy and white work.",
            style_analysis="Consistent.",
            improvements=["  Add a belt  ", "", "   ", "Cuff the jeans", "x", "y", "z"],
        )
    )
    result = OutfitCompatibilityService(fake).analyze([make_item()], "Office")
    assert result.score == 10.0
    assert result.verdict == "Sharp and cohesive."
    assert result.improvements == ["Add a belt", "Cuff the jeans", "x", "y", "z"]
    assert "Office" in fake.calls[0]["prompt"]
    assert "White Tee" in fake.calls[0]["prompt"]


def test_styling_advice_service_cleans_output():
    fake = FakeAI(StylingAdviceAI(advice="  Tuck it in. ", tips=[" Cuff sleeves ", "", " Add watch"]))
    result = StylingAdviceService(fake).advise([make_item()], occasion=None, name="Weekend")
    assert result.advice == "Tuck it in."
    assert result.tips == ["Cuff sleeves", "Add watch"]
    assert "Weekend" in fake.calls[0]["prompt"]


# ---------------------------------------------------------------------------
# API endpoints
# ---------------------------------------------------------------------------
def test_ai_status_without_key(client):
    response = client.get("/api/ai/status")
    assert response.status_code == 200
    body = response.json()
    assert body["configured"] is False
    assert body["provider"] == "gemini"


def test_ai_endpoints_return_503_without_key(client, image_file):
    response = client.post(
        "/api/ai/analyze-clothing",
        files={"image": image_file()},
    )
    assert response.status_code == 503
    assert "Gemini API key" in response.json()["detail"]

    response = client.post("/api/ai/compatibility", json={"item_ids": [1, 2]})
    assert response.status_code == 503


def test_analyze_clothing_endpoint_with_mocked_gemini(app, client, image_file):
    fake = FakeAI(
        ClothingAnalysisAI(
            category="Upper Wear",
            subcategory="T-Shirt",
            primary_colour="White",
            pattern="Solid",
            style="Casual",
            fabric="Cotton",
            fit="",
            sleeve_type="Half Sleeve",
            suggested_name="Classic White Tee",
            notes="Crew neck.",
        )
    )
    app.dependency_overrides[get_gemini_client] = lambda: fake
    response = client.post("/api/ai/analyze-clothing", files={"image": image_file()})
    assert response.status_code == 200
    analysis = response.json()["analysis"]
    assert analysis["category"] == "Upper Wear"
    assert analysis["subcategory"] == "T-Shirt"
    assert analysis["primary_colour"] == "White"
    assert analysis["fit"] is None
    assert analysis["suggested_name"] == "Classic White Tee"
    call = fake.calls[0]
    assert call["schema"] is ClothingAnalysisAI
    assert call["mime_type"] == "image/png"
    assert call["image"]
    assert "Upper Wear" in call["prompt"] and "Formal Shirt" in call["prompt"]


def test_analyze_clothing_rejects_invalid_image(app, client, image_file):
    fake = FakeAI(ClothingAnalysisAI())
    app.dependency_overrides[get_gemini_client] = lambda: fake
    response = client.post(
        "/api/ai/analyze-clothing",
        files={"image": ("bad.png", b"not-an-image", "image/png")},
    )
    assert response.status_code == 400
    assert fake.calls == []


def test_analyze_clothing_handles_provider_failure(app, client, image_file):
    fake = FakeAI(AIProviderError("Gemini is temporarily unavailable."))
    app.dependency_overrides[get_gemini_client] = lambda: fake
    response = client.post("/api/ai/analyze-clothing", files={"image": image_file()})
    assert response.status_code == 502
    assert "unavailable" in response.json()["detail"]


def _create(client, image_file, **overrides):
    response = client.post(
        "/api/clothing",
        data=clothing_form(**overrides),
        files={"image": image_file()},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_compatibility_endpoint_validates_items_and_returns_result(app, client, image_file):
    first = _create(client, image_file, name="White Tee")
    second = _create(
        client,
        image_file,
        name="Blue Jeans",
        category="Bottom Wear",
        subcategory="Jeans",
        primary_colour="Blue",
    )
    fake = FakeAI(
        CompatibilityAI(
            score=8.2,
            verdict="A relaxed everyday pairing.",
            colour_analysis="White and blue are fresh.",
            style_analysis="Both casual.",
            improvements=["Add a belt"],
        )
    )
    app.dependency_overrides[get_gemini_client] = lambda: fake

    # One item fails request validation
    assert client.post("/api/ai/compatibility", json={"item_ids": [first["id"]]}).status_code == 422

    # Non-existent item -> 404
    assert client.post("/api/ai/compatibility", json={"item_ids": [first["id"], 9999]}).status_code == 404

    response = client.post(
        "/api/ai/compatibility",
        json={"item_ids": [first["id"], second["id"]], "occasion": "Casual outing"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["score"] == 8.2
    assert body["verdict"] == "A relaxed everyday pairing."
    assert body["improvements"] == ["Add a belt"]
    assert "Blue Jeans" in fake.calls[0]["prompt"]


def test_styling_advice_endpoint(app, client, image_file):
    item = _create(client, image_file)
    fake = FakeAI(StylingAdviceAI(advice="Keep it simple.", tips=["Tuck the tee", "Add white sneakers"]))
    app.dependency_overrides[get_gemini_client] = lambda: fake
    response = client.post(
        "/api/ai/styling-advice",
        json={"item_ids": [item["id"]], "occasion": "Casual outing", "name": "Sunday"},
    )
    assert response.status_code == 200
    assert response.json() == {"advice": "Keep it simple.", "tips": ["Tuck the tee", "Add white sneakers"]}
    assert client.post("/api/ai/styling-advice", json={"item_ids": []}).status_code == 422


def test_ai_status_configured_when_key_in_settings(app, client):
    from app.schemas.settings import SettingsUpdate
    from app.services.settings_service import SettingsService

    with app.state.sessionmaker() as db:
        SettingsService(db, app.state.settings).update(SettingsUpdate(gemini_api_key="AIza-test-key-1234"))
    response = client.get("/api/ai/status")
    assert response.status_code == 200
    body = response.json()
    assert body["configured"] is True
    assert body["model"]
