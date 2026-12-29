import type {
  AIStatus,
  AppSettings,
  ClothingItem,
  Outfit,
  OutfitItem,
  OutfitRole,
  RecommendedOutfit,
  WardrobeStats,
} from "@/types";

export function makeItem(overrides: Partial<ClothingItem> = {}): ClothingItem {
  return {
    id: 1,
    name: "Classic White Tee",
    category: "Upper Wear",
    subcategory: "T-Shirt",
    primary_colour: "White",
    secondary_colour: null,
    pattern: "Solid",
    style: "Casual",
    fabric: "Cotton",
    fit: "Regular",
    sleeve_type: "Half Sleeve",
    season: "All-season",
    brand: null,
    purchase_price: null,
    purchase_date: null,
    image_path: "2026/12/tee.jpg",
    image_url: "/uploads/2026/12/tee.jpg",
    notes: null,
    is_favourite: false,
    created_at: "2026-01-01T10:00:00Z",
    updated_at: "2026-01-01T10:00:00Z",
    ...overrides,
  };
}

export const ITEMS = {
  tee: makeItem({ id: 1, name: "White Tee", primary_colour: "White", subcategory: "T-Shirt" }),
  blazer: makeItem({
    id: 2,
    name: "Navy Blazer",
    primary_colour: "Navy",
    subcategory: "Blazer",
    image_path: "2026/12/blazer.jpg",
    image_url: "/uploads/2026/12/blazer.jpg",
  }),
  jeans: makeItem({
    id: 3,
    name: "Blue Jeans",
    category: "Bottom Wear",
    subcategory: "Jeans",
    primary_colour: "Blue",
    image_path: "2026/12/jeans.jpg",
    image_url: "/uploads/2026/12/jeans.jpg",
  }),
  sneakers: makeItem({
    id: 4,
    name: "White Sneakers",
    category: "Footwear",
    subcategory: "Sneakers",
    primary_colour: "White",
    image_path: "2026/12/sneakers.jpg",
    image_url: "/uploads/2026/12/sneakers.jpg",
  }),
  belt: makeItem({
    id: 5,
    name: "Brown Belt",
    category: "Accessories",
    subcategory: "Belt",
    primary_colour: "Brown",
    image_path: "2026/12/belt.jpg",
    image_url: "/uploads/2026/12/belt.jpg",
  }),
  watch: makeItem({
    id: 6,
    name: "Silver Watch",
    category: "Accessories",
    subcategory: "Watch",
    primary_colour: "Silver",
    image_path: "2026/12/watch.jpg",
    image_url: "/uploads/2026/12/watch.jpg",
  }),
  hoodie: makeItem({
    id: 7,
    name: "Grey Hoodie",
    primary_colour: "Grey",
    subcategory: "Hoodie",
    image_path: "2026/12/hoodie.jpg",
    image_url: "/uploads/2026/12/hoodie.jpg",
  }),
};

export function makeOutfit(
  id: number,
  name: string,
  overrides: Partial<Outfit> = {},
  entries: { item: ClothingItem; role: OutfitRole }[] = [
    { item: ITEMS.tee, role: "upper" },
    { item: ITEMS.jeans, role: "bottom" },
    { item: ITEMS.sneakers, role: "footwear" },
  ]
): Outfit {
  const items: OutfitItem[] = entries.map((entry, index) => ({
    id: id * 100 + index,
    clothing_item_id: entry.item.id,
    role: entry.role,
    clothing_item: entry.item,
  }));
  return {
    id,
    name,
    description: "Easy weekend look.",
    occasion: "Casual outing",
    source: "manual",
    tags: ["weekend"],
    is_favourite: false,
    created_at: "2026-01-02T10:00:00Z",
    updated_at: "2026-01-02T10:00:00Z",
    items,
    ...overrides,
  };
}

export function makeRecommendedOutfit(overrides: Partial<RecommendedOutfit> = {}): RecommendedOutfit {
  return {
    name: "Smart Lunch",
    upper: ITEMS.blazer,
    bottom: ITEMS.jeans,
    footwear: ITEMS.sneakers,
    accessories: [ITEMS.belt],
    layering: [],
    all_items: [ITEMS.blazer, ITEMS.jeans, ITEMS.sneakers, ITEMS.belt],
    why_it_works: "Clean basics with a sharp jacket.",
    colour_coordination: "Navy and blue with a crisp white finish.",
    occasion_suitability: "Perfect for a relaxed lunch.",
    weather_suitability: "Breathable for mild weather.",
    styling_tips: ["Roll the sleeves", "Keep the tee untucked"],
    rating: 9.1,
    ...overrides,
  };
}

export function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    default_location: "Bengaluru",
    temperature_unit: "celsius",
    default_outfit_style: "Smart casual",
    default_gemini_model: "gemini-2.5-flash",
    max_upload_mb: 10,
    image_max_dimension: 1600,
    gemini_api_key_configured: false,
    gemini_api_key_masked: null,
    gemini_key_source: "none",
    gemini_models: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro", "gemini-2.0-flash"],
    app_version: "1.0.0",
    data_dir: "/data/wardrobe.db",
    uploads_dir: "/data/uploads",
    ...overrides,
  };
}

export function makeStats(overrides: Partial<WardrobeStats> = {}): WardrobeStats {
  return {
    total: 0,
    upper_wear: 0,
    bottom_wear: 0,
    footwear: 0,
    accessories: 0,
    favourites: 0,
    category_breakdown: [
      { category: "Upper Wear", count: 0 },
      { category: "Bottom Wear", count: 0 },
      { category: "Footwear", count: 0 },
      { category: "Accessories", count: 0 },
    ],
    recently_added: [],
    favourite_outfits: [],
    total_outfits: 0,
    favourite_outfit_count: 0,
    ...overrides,
  };
}

export const AI_NOT_CONFIGURED: AIStatus = {
  configured: false,
  model: "gemini-2.5-flash",
  provider: "gemini",
  message: "No Gemini API key configured.",
};

export const AI_CONFIGURED: AIStatus = {
  configured: true,
  model: "gemini-2.5-flash",
  provider: "gemini",
};
