import type { OutfitRole } from "@/types";

export const COLOURS = [
  "Black",
  "White",
  "Off-White",
  "Cream",
  "Beige",
  "Brown",
  "Tan",
  "Grey",
  "Charcoal",
  "Navy",
  "Blue",
  "Light Blue",
  "Dark Blue",
  "Teal",
  "Green",
  "Olive",
  "Yellow",
  "Mustard",
  "Orange",
  "Rust",
  "Red",
  "Maroon",
  "Burgundy",
  "Pink",
  "Purple",
  "Lavender",
  "Gold",
  "Silver",
  "Multicolour",
];

export const PATTERNS = [
  "Solid",
  "Striped",
  "Checked",
  "Printed",
  "Graphic",
  "Floral",
  "Polka Dot",
  "Textured",
  "Colourblock",
  "Embroidered",
  "Camouflage",
  "Other",
];

export const STYLES = ["Casual", "Formal", "Smart Casual", "Sporty", "Ethnic", "Streetwear"];
export const FITS = ["Slim", "Regular", "Relaxed", "Oversized"];
export const SEASONS = ["Summer", "Winter", "Monsoon", "All-season"];
export const SLEEVE_TYPES = [
  "Sleeveless",
  "Short Sleeve",
  "Half Sleeve",
  "Three-Quarter Sleeve",
  "Long Sleeve",
  "Full Sleeve",
];

export const OCCASIONS = [
  "Office",
  "Office party",
  "Casual outing",
  "Date",
  "Dinner",
  "Wedding",
  "Birthday party",
  "College",
  "Travel",
  "Gym",
  "Family gathering",
  "Formal event",
  "Custom occasion",
];

export const GROUP_TYPES = [
  "Friends",
  "Colleagues",
  "Family",
  "Partner",
  "Client/business meeting",
  "Solo outing",
  "Custom group",
];

export const DRESS_PREFERENCES = [
  "Casual",
  "Smart casual",
  "Formal",
  "Streetwear",
  "Minimal",
  "Elegant",
  "Surprise me",
];

export const ROLE_LABELS: Record<OutfitRole, string> = {
  upper: "Upper wear",
  bottom: "Bottom wear",
  footwear: "Footwear",
  accessory: "Accessories",
  layering: "Layering",
};

export const ROLE_CATEGORY: Record<OutfitRole, string> = {
  upper: "Upper Wear",
  bottom: "Bottom Wear",
  footwear: "Footwear",
  accessory: "Accessories",
  layering: "Upper Wear",
};

/** Suggested layering subcategories (used to make builder suggestions smarter). */
export const LAYERING_SUBCATEGORIES = ["Jacket", "Blazer", "Coat", "Hoodie", "Cardigan", "Sweater", "Sweatshirt"];

export const ITEM_SORT_OPTIONS = [
  { value: "recent", label: "Recently added" },
  { value: "name", label: "Alphabetically (A–Z)" },
  { value: "oldest", label: "Oldest first" },
  { value: "category", label: "Category" },
];

export const OUTFIT_SORT_OPTIONS = [
  { value: "recent", label: "Recently added" },
  { value: "name", label: "Alphabetically (A–Z)" },
  { value: "oldest", label: "Oldest first" },
];
