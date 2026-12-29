import { afterEach, describe, expect, it, vi } from "vitest";

import {
  assetUrl,
  cn,
  formatCurrency,
  formatDate,
  formatRelative,
  formatTemp,
  initials,
  pluralize,
  recommendedOutfitToPayload,
} from "@/lib/utils";

describe("cn", () => {
  it("merges class names and resolves Tailwind conflicts", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
    expect(cn("text-foreground", false && "hidden", undefined, "font-medium")).toBe("text-foreground font-medium");
  });
});

describe("assetUrl", () => {
  it("returns an empty string for empty input", () => {
    expect(assetUrl(null)).toBe("");
    expect(assetUrl(undefined)).toBe("");
    expect(assetUrl("")).toBe("");
  });

  it("prefixes relative API upload paths", () => {
    expect(assetUrl("/uploads/2026/12/a.jpg")).toBe("/uploads/2026/12/a.jpg");
    expect(assetUrl("uploads/a.jpg")).toBe("/uploads/a.jpg");
  });

  it("leaves absolute, blob and data URLs untouched", () => {
    expect(assetUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
    expect(assetUrl("blob:abc")).toBe("blob:abc");
    expect(assetUrl("data:image/png;base64,abc")).toBe("data:image/png;base64,abc");
  });
});

describe("date and number formatting", () => {
  it("formats dates and handles invalid/missing values", () => {
    expect(formatDate("2025-06-15")).toContain("2025");
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("not-a-date")).toBe("—");
  });

  it("formats relative time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-10T12:00:00Z"));
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

    expect(formatRelative(ago(20 * 1000))).toBe("Just now");
    expect(formatRelative(ago(5 * 60 * 1000))).toBe("5m ago");
    expect(formatRelative(ago(3 * 60 * 60 * 1000))).toBe("3h ago");
    expect(formatRelative(ago(2 * 24 * 60 * 60 * 1000))).toBe("2d ago");
    expect(formatRelative(ago(40 * 24 * 60 * 60 * 1000))).toContain("2025");
    expect(formatRelative(null)).toBe("—");
    expect(formatRelative("nonsense")).toBe("—");
    vi.useRealTimers();
  });

  it("formats currency and plurals", () => {
    expect(formatCurrency(1499.5)).toBe("1,499.5");
    expect(formatCurrency(0)).toBe("0");
    expect(formatCurrency(null)).toBe("—");
    expect(pluralize(1, "look")).toBe("1 look");
    expect(pluralize(2, "look")).toBe("2 looks");
    expect(pluralize(3, "box", "boxes")).toBe("3 boxes");
  });

  it("builds initials", () => {
    expect(initials("White Oxford Shirt")).toBe("WO");
    expect(initials("tee")).toBe("T");
    expect(initials("  ")).toBe("");
  });

  it("formats temperatures in both units", () => {
    expect(formatTemp(24.4)).toBe("24°C");
    expect(formatTemp(24.6)).toBe("25°C");
    expect(formatTemp(0, "fahrenheit")).toBe("32°F");
    expect(formatTemp(100, "fahrenheit")).toBe("212°F");
    expect(formatTemp(20, "celsius")).toBe("20°C");
    expect(formatTemp(null)).toBe("—");
    expect(formatTemp(undefined)).toBe("—");
    expect(formatTemp(Number.NaN)).toBe("—");
  });
});

describe("recommendedOutfitToPayload", () => {
  const item = (id: number) => ({ id }) as never;

  it("maps every role to an outfit payload", () => {
    const payload = recommendedOutfitToPayload(
      {
        name: "Smart Lunch",
        upper: item(1),
        bottom: item(2),
        footwear: item(3),
        accessories: [item(4), item(5)],
        layering: [item(6)],
        why_it_works: "Clean and sharp.",
        colour_coordination: "Navy anchors the look.",
        styling_tips: ["Tuck the shirt"],
        rating: 9.1,
      },
      "Office",
      ["AI styled"]
    );

    expect(payload).toEqual({
      name: "Smart Lunch",
      description: "Clean and sharp.\n\nNavy anchors the look.",
      occasion: "Office",
      tags: ["AI styled"],
      source: "ai",
      is_favourite: false,
      items: [
        { clothing_item_id: 1, role: "upper" },
        { clothing_item_id: 2, role: "bottom" },
        { clothing_item_id: 3, role: "footwear" },
        { clothing_item_id: 4, role: "accessory" },
        { clothing_item_id: 5, role: "accessory" },
        { clothing_item_id: 6, role: "layering" },
      ],
    });
  });

  it("skips missing optional roles and empty descriptions", () => {
    const payload = recommendedOutfitToPayload({
      name: "Solo",
      upper: item(1),
      bottom: null,
      footwear: null,
      accessories: [],
      layering: [],
    });
    expect(payload.items).toEqual([{ clothing_item_id: 1, role: "upper" }]);
    expect(payload.description).toBeNull();
    expect(payload.occasion).toBeNull();
    expect(payload.tags).toEqual([]);
    expect(payload.source).toBe("ai");
  });
});

afterEach(() => {
  vi.useRealTimers();
});
