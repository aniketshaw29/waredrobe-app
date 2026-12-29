import type {
  AIStatus,
  AnalysisResponse,
  AppSettings,
  Category,
  ClothingItem,
  ClothingPayload,
  CompatibilityResponse,
  FilterOptions,
  Outfit,
  OutfitPayload,
  RecommendationHistoryEntry,
  RecommendationRequest,
  RecommendationResponse,
  SettingsUpdate,
  StylingAdviceResponse,
  WardrobeFilters,
  WardrobeStats,
  WeatherResponse,
} from "@/types";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function extractMessage(body: unknown, fallback: string): string {
  if (typeof body === "string" && body) return body;
  if (body && typeof body === "object") {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const msgs = detail
        .map((entry) => {
          if (typeof entry === "string") return entry;
          if (entry && typeof entry === "object" && "msg" in entry) {
            const loc = Array.isArray((entry as { loc?: unknown[] }).loc)
              ? (entry as { loc: unknown[] }).loc.filter((p) => p !== "body").join(".")
              : "";
            return loc ? `${loc}: ${(entry as { msg: string }).msg}` : (entry as { msg: string }).msg;
          }
          return null;
        })
        .filter(Boolean);
      if (msgs.length) return msgs.join("; ");
    }
    const message = (body as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api${path}`, options);
  } catch {
    throw new ApiError("Cannot reach the local server. Is the backend running?", 0);
  }

  if (!response.ok) {
    let body: unknown = null;
    const text = await response.text().catch(() => "");
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    throw new ApiError(
      extractMessage(body, `Request failed with status ${response.status}`),
      response.status,
      body
    );
  }

  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return (await response.text()) as unknown as T;
  }
  return (await response.json()) as T;
}

function jsonBody(method: string, data: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

function payloadToFormData(payload: ClothingPayload, image?: File | null): FormData {
  const form = new FormData();
  if (image) form.append("image", image);
  form.append("name", payload.name);
  form.append("category", payload.category);
  form.append("primary_colour", payload.primary_colour);
  form.append("is_favourite", String(payload.is_favourite));
  const nullable: (keyof ClothingPayload)[] = [
    "subcategory",
    "secondary_colour",
    "pattern",
    "style",
    "fabric",
    "fit",
    "sleeve_type",
    "season",
    "brand",
    "notes",
  ];
  for (const key of nullable) {
    const value = payload[key];
    if (value !== null && value !== undefined && value !== "") form.append(key, String(value));
  }
  if (payload.purchase_price !== null && payload.purchase_price !== undefined) {
    form.append("purchase_price", String(payload.purchase_price));
  }
  if (payload.purchase_date) form.append("purchase_date", payload.purchase_date);
  return form;
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
export const api = {
  health: () => request<{ status: string; app: string; version: string }>("/health"),

  // -------------------------------------------------------------------------
  // Categories
  // -------------------------------------------------------------------------
  getCategories: () => request<Category[]>("/categories"),
  createCategory: (name: string) => request<Category>("/categories", jsonBody("POST", { name })),
  createSubcategory: (parentId: number, name: string) =>
    request<Category>(`/categories/${parentId}/subcategories`, jsonBody("POST", { name })),
  deleteCategory: (id: number) => request<void>(`/categories/${id}`, { method: "DELETE" }),

  // -------------------------------------------------------------------------
  // Clothing
  // -------------------------------------------------------------------------
  getClothing: (filters: WardrobeFilters = {}) =>
    request<ClothingItem[]>(
      `/clothing${buildQuery({
        search: filters.search,
        category: filters.category,
        subcategory: filters.subcategory,
        colour: filters.colour,
        style: filters.style,
        season: filters.season,
        brand: filters.brand,
        favourites: filters.favourites ? true : undefined,
        sort: filters.sort,
      })}`
    ),
  getClothingItem: (id: number) => request<ClothingItem>(`/clothing/${id}`),
  createClothing: (payload: ClothingPayload, image: File) =>
    request<ClothingItem>("/clothing", { method: "POST", body: payloadToFormData(payload, image) }),
  updateClothing: (id: number, payload: ClothingPayload) =>
    request<ClothingItem>(`/clothing/${id}`, jsonBody("PUT", payload)),
  replaceClothingImage: (id: number, image: File) => {
    const form = new FormData();
    form.append("image", image);
    return request<ClothingItem>(`/clothing/${id}/image`, { method: "PUT", body: form });
  },
  deleteClothing: (id: number) => request<void>(`/clothing/${id}`, { method: "DELETE" }),
  toggleClothingFavourite: (id: number) =>
    request<ClothingItem>(`/clothing/${id}/favourite`, { method: "PATCH" }),
  getFilterOptions: () => request<FilterOptions>("/clothing/filter-options"),
  getStats: () => request<WardrobeStats>("/clothing/stats"),

  // -------------------------------------------------------------------------
  // AI
  // -------------------------------------------------------------------------
  getAiStatus: () => request<AIStatus>("/ai/status"),
  analyzeClothing: (image: File) => {
    const form = new FormData();
    form.append("image", image);
    return request<AnalysisResponse>("/ai/analyze-clothing", { method: "POST", body: form });
  },
  compatibility: (payload: { item_ids: number[]; occasion?: string | null }) =>
    request<CompatibilityResponse>("/ai/compatibility", jsonBody("POST", payload)),
  stylingAdvice: (payload: { item_ids: number[]; occasion?: string | null; name?: string | null }) =>
    request<StylingAdviceResponse>("/ai/styling-advice", jsonBody("POST", payload)),

  // -------------------------------------------------------------------------
  // Weather
  // -------------------------------------------------------------------------
  getWeather: (location: string) =>
    request<WeatherResponse>(`/weather${buildQuery({ location })}`),

  // -------------------------------------------------------------------------
  // Recommendations
  // -------------------------------------------------------------------------
  generateRecommendations: (payload: RecommendationRequest) =>
    request<RecommendationResponse>("/recommendations", jsonBody("POST", payload)),
  getRecommendationHistory: (limit = 20) =>
    request<RecommendationHistoryEntry[]>(`/recommendations/history${buildQuery({ limit })}`),
  getRecommendationHistoryItem: (id: number) =>
    request<RecommendationHistoryEntry>(`/recommendations/history/${id}`),

  // -------------------------------------------------------------------------
  // Outfits
  // -------------------------------------------------------------------------
  getOutfits: (filters: { favourite?: boolean; search?: string; sort?: string } = {}) =>
    request<Outfit[]>(
      `/outfits${buildQuery({
        favourite: filters.favourite ? true : undefined,
        search: filters.search,
        sort: filters.sort,
      })}`
    ),
  getOutfit: (id: number) => request<Outfit>(`/outfits/${id}`),
  createOutfit: (payload: OutfitPayload) => request<Outfit>("/outfits", jsonBody("POST", payload)),
  updateOutfit: (id: number, payload: Partial<OutfitPayload>) =>
    request<Outfit>(`/outfits/${id}`, jsonBody("PUT", payload)),
  deleteOutfit: (id: number) => request<void>(`/outfits/${id}`, { method: "DELETE" }),
  toggleOutfitFavourite: (id: number) =>
    request<Outfit>(`/outfits/${id}/favourite`, { method: "PATCH" }),

  // -------------------------------------------------------------------------
  // Settings
  // -------------------------------------------------------------------------
  getSettings: () => request<AppSettings>("/settings"),
  updateSettings: (payload: SettingsUpdate) => request<AppSettings>("/settings", jsonBody("PUT", payload)),
};

// ---------------------------------------------------------------------------
// Export / backup download URLs
// ---------------------------------------------------------------------------
export const exportUrls = {
  backup: () => `${API_BASE}/api/export/backup`,
  wardrobeJson: () => `${API_BASE}/api/export/wardrobe?format=json`,
  wardrobeCsv: () => `${API_BASE}/api/export/wardrobe?format=csv`,
};
