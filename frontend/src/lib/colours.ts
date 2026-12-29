const COLOUR_HEX: Record<string, string> = {
  Black: "#1c1b1a",
  White: "#ffffff",
  "Off-White": "#f3efe7",
  Cream: "#f4ecd8",
  Beige: "#e3d5bd",
  Brown: "#7a5236",
  Tan: "#c8a27a",
  Grey: "#9a9a9a",
  Charcoal: "#3b3b3d",
  Navy: "#1f2a44",
  Blue: "#3b6ea5",
  "Light Blue": "#a9c7e8",
  "Dark Blue": "#263f6a",
  Teal: "#2f7f7a",
  Green: "#3f7d4e",
  Olive: "#6b7444",
  Yellow: "#e6c84f",
  Mustard: "#c9a227",
  Orange: "#d97a32",
  Rust: "#a9552f",
  Red: "#b23a3a",
  Maroon: "#6d1f2b",
  Burgundy: "#72243a",
  Pink: "#e3a5b4",
  Purple: "#6d4d8f",
  Lavender: "#c3b1e1",
  Gold: "#c7a94a",
  Silver: "#c9ccd1",
  Multicolour: "conic-gradient(#e57373, #f2c94c, #6fcf97, #56ccf2, #9b51e0, #e57373)",
};

export function colourHex(name?: string | null): string {
  if (!name) return "hsl(36 12% 86%)";
  return COLOUR_HEX[name] ?? "#d6d0c6";
}

export function isGradientColour(name?: string | null): boolean {
  return !!name && colourHex(name).includes("gradient");
}
