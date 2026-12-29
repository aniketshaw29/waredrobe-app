import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, api, exportUrls } from "@/services/api";
import type { ClothingPayload } from "@/types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(response: Response | Error | (() => Response | Error)) {
  const fn = vi.fn().mockImplementation(() => {
    const value = typeof response === "function" ? response() : response;
    if (value instanceof Error) return Promise.reject(value);
    // A Response body can only be consumed once, so clone when the same instance is reused
    return Promise.resolve(value.clone());
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api request building", () => {
  it("builds clothing query strings and skips empty filters", async () => {
    const fetchMock = mockFetch(jsonResponse([]));
    await api.getClothing({ search: "white tee", category: "Upper Wear", favourites: true, sort: "name" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/clothing?search=white+tee&category=Upper+Wear&favourites=true&sort=name");
    expect(options).toEqual({});

    await api.getClothing({});
    expect(fetchMock.mock.calls[1][0]).toBe("/api/clothing");
  });

  it("sends JSON bodies with the right method and headers", async () => {
    const fetchMock = mockFetch(jsonResponse({ configured: false }));
    await api.updateSettings({ default_location: "Pune", max_upload_mb: 8 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/settings");
    expect(options.method).toBe("PUT");
    expect(options.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(options.body)).toEqual({ default_location: "Pune", max_upload_mb: 8 });
  });

  it("uploads clothing as multipart form data and omits empty optional fields", async () => {
    const fetchMock = mockFetch(jsonResponse({ id: 1 }, 201));
    const payload: ClothingPayload = {
      name: "White Tee",
      category: "Upper Wear",
      subcategory: "T-Shirt",
      primary_colour: "White",
      secondary_colour: null,
      pattern: "Solid",
      style: "Casual",
      fabric: null,
      fit: null,
      sleeve_type: "Half Sleeve",
      season: "All-season",
      brand: "",
      purchase_price: 499.5,
      purchase_date: "2025-05-01",
      notes: null,
      is_favourite: true,
    };
    const file = new File(["image-bytes"], "tee.png", { type: "image/png" });
    await api.createClothing(payload, file);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/clothing");
    expect(options.method).toBe("POST");
    const body = options.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("name")).toBe("White Tee");
    expect(body.get("category")).toBe("Upper Wear");
    expect(body.get("subcategory")).toBe("T-Shirt");
    expect(body.get("primary_colour")).toBe("White");
    expect(body.get("is_favourite")).toBe("true");
    expect(body.get("purchase_price")).toBe("499.5");
    expect(body.get("purchase_date")).toBe("2025-05-01");
    expect(body.get("secondary_colour")).toBeNull();
    expect(body.get("fabric")).toBeNull();
    expect(body.get("brand")).toBeNull();
    expect(body.get("image")).toBeInstanceOf(File);
  });

  it("handles 204 responses without parsing a body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await api.deleteClothing(7);
    expect(result).toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/clothing/7");
    expect(fetchMock.mock.calls[0][1]).toEqual({ method: "DELETE" });
  });

  it("uses the delete verb for outfits and the patch verb for favourites", async () => {
    const fetchMock = mockFetch(jsonResponse({ id: 3, is_favourite: true }));
    await api.deleteOutfit(3);
    await api.toggleOutfitFavourite(3);
    await api.toggleClothingFavourite(9);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/outfits/3");
    expect(fetchMock.mock.calls[0][1]).toEqual({ method: "DELETE" });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/outfits/3/favourite");
    expect(fetchMock.mock.calls[1][1]).toEqual({ method: "PATCH" });
    expect(fetchMock.mock.calls[2][0]).toBe("/api/clothing/9/favourite");
  });
});

describe("api error handling", () => {
  it("turns detail strings into ApiError", async () => {
    mockFetch(jsonResponse({ detail: "Clothing item not found." }, 404));
    await expect(api.getClothingItem(99)).rejects.toMatchObject({
      name: "ApiError",
      message: "Clothing item not found.",
      status: 404,
    });
  });

  it("flattens FastAPI validation arrays into readable messages", async () => {
    mockFetch(
      jsonResponse(
        {
          detail: [
            { loc: ["body", "name"], msg: "Field required" },
            { loc: ["body", "items", 0, "role"], msg: "Input should be 'upper'" },
          ],
        },
        422
      )
    );
    await expect(api.createOutfit({ name: "", items: [] })).rejects.toMatchObject({
      status: 422,
      message: "name: Field required; items.0.role: Input should be 'upper'",
    });
  });

  it("falls back to a generic message when the body has no detail", async () => {
    mockFetch(new Response("oops", { status: 500, headers: { "Content-Type": "text/plain" } }));
    await expect(api.health()).rejects.toMatchObject({ status: 500, message: "oops" });
  });

  it("reports unreachable servers with status 0", async () => {
    mockFetch(new TypeError("Failed to fetch"));
    const error = await api.getStats().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      message: "Cannot reach the local server. Is the backend running?",
    });
  });
});

describe("export URLs", () => {
  it("points to the export and backup endpoints", () => {
    expect(exportUrls.backup()).toBe("/api/export/backup");
    expect(exportUrls.wardrobeJson()).toBe("/api/export/wardrobe?format=json");
    expect(exportUrls.wardrobeCsv()).toBe("/api/export/wardrobe?format=csv");
  });
});
