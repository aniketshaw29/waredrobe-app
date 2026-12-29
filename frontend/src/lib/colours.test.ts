import { describe, expect, it } from "vitest";

import { colourHex, isGradientColour } from "@/lib/colours";

describe("colourHex", () => {
  it("returns the curated hex for known colours", () => {
    expect(colourHex("Black")).toBe("#1c1b1a");
    expect(colourHex("White")).toBe("#ffffff");
    expect(colourHex("Navy")).toBe("#1f2a44");
  });

  it("falls back gracefully for unknown or missing colours", () => {
    expect(colourHex("Neon Green")).toBe("#d6d0c6");
    expect(colourHex(null)).toBe("hsl(36 12% 86%)");
    expect(colourHex(undefined)).toBe("hsl(36 12% 86%)");
    expect(colourHex("")).toBe("hsl(36 12% 86%)");
  });

  it("handles multicolour as a gradient", () => {
    expect(isGradientColour("Multicolour")).toBe(true);
    expect(isGradientColour("Black")).toBe(false);
    expect(isGradientColour(null)).toBe(false);
  });
});
