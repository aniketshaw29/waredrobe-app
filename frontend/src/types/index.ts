export interface Category {
  id: number;
  name: string;
  parent_id: number | null;
  is_custom: boolean;
  sort_order: number;
  children: Category[];
}

export interface ClothingItem {
  id: number;
  name: string;
  category: string;
  subcategory: string | null;
  primary_colour: string;
  secondary_colour: string | null;
  pattern: string | null;
  style: string | null;
  fabric: string | null;
  fit: string | null;
  sleeve_type: string | null;
  season: string | null;
  brand: string | null;
  purchase_price: number | null;
  purchase_date: string | null;
  image_path: string;
  image_url: string;
  notes: string | null;
  is_favourite: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClothingPayload {
  name: string;
  category: string;
  subcategory: string | null;
  primary_colour: string;
  secondary_colour: string | null;
  pattern: string | null;
  style: string | null;
  fabric: string | null;
  fit: string | null;
  sleeve_type: string | null;
  season: string | null;
  brand: string | null;
  purchase_price: number | null;
  purchase_date: string | null;
  notes: string | null;
  is_favourite: boolean;
}

export interface WardrobeFilters {
  search?: string;
  category?: string;
  subcategory?: string;
  colour?: string;
  style?: string;
  season?: string;
  brand?: string;
  favourites?: boolean;
  sort?: "recent" | "name" | "oldest" | "category";
}

export interface FilterOptions {
  categories: string[];
  subcategories: Record<string, string[]>;
  colours: string[];
  styles: string[];
  seasons: string[];
  brands: string[];
}

export interface WardrobeStats {
  total: number;
  upper_wear: number;
  bottom_wear: number;
  footwear: number;
  accessories: number;
  favourites: number;
  category_breakdown: { category: string; count: number }[];
  recently_added: ClothingItem[];
  favourite_outfits: Outfit[];
  total_outfits: number;
  favourite_outfit_count: number;
}

export interface OutfitItem {
  id: number;
  clothing_item_id: number;
  role: OutfitRole;
  clothing_item: ClothingItem;
}

export type OutfitRole = "upper" | "bottom" | "footwear" | "accessory" | "layering";

export interface Outfit {
  id: number;
  name: string;
  description: string | null;
  occasion: string | null;
  source: "manual" | "ai" | string;
  tags: string[];
  is_favourite: boolean;
  created_at: string;
  updated_at: string;
  items: OutfitItem[];
}

export interface OutfitPayload {
  name: string;
  description?: string | null;
  occasion?: string | null;
  tags?: string[];
  is_favourite?: boolean;
  source?: string;
  items: { clothing_item_id: number; role: OutfitRole }[];
}

export interface WeatherContext {
  source: "auto" | "manual" | "none" | string;
  location?: string | null;
  temperature_c?: number | null;
  feels_like_c?: number | null;
  humidity?: number | null;
  wind_kph?: number | null;
  precipitation_mm?: number | null;
  condition?: string | null;
  summary: string;
  is_rainy?: boolean;
}

export interface WeatherResponse {
  available: boolean;
  weather: WeatherContext;
  message?: string | null;
}

export type WeatherMode = "auto" | "manual";

export interface RecommendationRequest {
  occasion: string;
  custom_occasion?: string | null;
  location?: string | null;
  weather_mode: WeatherMode;
  manual_weather?: string | null;
  group_type: string;
  custom_group?: string | null;
  dress_preference: string;
  additional_instructions?: string | null;
  count: number;
  exclude_outfit_names?: string[];
}

export interface RecommendedOutfit {
  name: string;
  upper: ClothingItem | null;
  bottom: ClothingItem | null;
  footwear: ClothingItem | null;
  accessories: ClothingItem[];
  layering: ClothingItem[];
  all_items: ClothingItem[];
  why_it_works: string;
  colour_coordination: string;
  occasion_suitability: string;
  weather_suitability: string;
  styling_tips: string[];
  rating: number;
}

export interface RecommendationResponse {
  history_id: number;
  occasion: string;
  location: string | null;
  weather: WeatherContext;
  outfits: RecommendedOutfit[];
  rejected_count: number;
  message?: string | null;
}

export interface RecommendationHistoryEntry {
  id: number;
  occasion: string;
  location: string | null;
  weather_context: WeatherContext;
  group_type: string | null;
  user_preferences: string | null;
  recommendation_json: {
    outfits?: RecommendedOutfit[];
    weather?: WeatherContext;
    dress_preference?: string;
    count?: number;
  };
  created_at: string;
}

export interface ClothingAnalysis {
  category: string | null;
  subcategory: string | null;
  primary_colour: string | null;
  secondary_colour: string | null;
  pattern: string | null;
  style: string | null;
  fabric: string | null;
  fit: string | null;
  sleeve_type: string | null;
  suggested_name: string | null;
  notes: string | null;
}

export interface AnalysisResponse {
  analysis: ClothingAnalysis;
  message?: string | null;
}

export interface CompatibilityResponse {
  score: number;
  verdict: string;
  colour_analysis: string;
  style_analysis: string;
  improvements: string[];
}

export interface StylingAdviceResponse {
  advice: string;
  tips: string[];
}

export interface AIStatus {
  configured: boolean;
  model: string;
  provider: string;
  message?: string;
}

export interface AppSettings {
  default_location: string;
  temperature_unit: "celsius" | "fahrenheit" | string;
  default_outfit_style: string;
  default_gemini_model: string;
  max_upload_mb: number;
  image_max_dimension: number;
  gemini_api_key_configured: boolean;
  gemini_api_key_masked: string | null;
  gemini_key_source: "settings" | "env" | "none" | string;
  gemini_models: string[];
  app_version: string;
  data_dir: string;
  uploads_dir: string;
}

export interface SettingsUpdate {
  default_location?: string;
  temperature_unit?: string;
  default_outfit_style?: string;
  default_gemini_model?: string;
  max_upload_mb?: number;
  image_max_dimension?: number;
  gemini_api_key?: string | null;
  clear_gemini_api_key?: boolean;
}
