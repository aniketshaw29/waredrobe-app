import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

/** Resolve an image path returned by the API (e.g. "/uploads/2026/12/x.jpg"). */
export function assetUrl(path?: string | null): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path) || path.startsWith("blob:") || path.startsWith("data:")) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export function formatDate(value?: string | null, opts?: Intl.DateTimeFormatOptions): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", opts ?? { month: "short", day: "numeric", year: "numeric" });
}

export function formatRelative(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value);
}

export function formatCurrency(value?: number | null): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : plural ?? `${singular}s`}`;
}

export function initials(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function formatTemp(celsius: number | null | undefined, unit?: string | null): string {
  if (celsius === null || celsius === undefined || Number.isNaN(celsius)) return "—";
  if (unit === "fahrenheit") {
    return `${Math.round((celsius * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(celsius)}°C`;
}

/** Build an outfit payload (item ids + roles) from a recommended outfit. */
export function recommendedOutfitToPayload(outfit: {
  name: string;
  upper: { id: number } | null;
  bottom: { id: number } | null;
  footwear: { id: number } | null;
  accessories: { id: number }[];
  layering: { id: number }[];
  why_it_works?: string;
  colour_coordination?: string;
  occasion_suitability?: string;
  weather_suitability?: string;
  styling_tips?: string[];
  rating?: number;
}, occasion?: string | null, tags: string[] = []) {
  const items: { clothing_item_id: number; role: "upper" | "bottom" | "footwear" | "accessory" | "layering" }[] = [];
  if (outfit.upper) items.push({ clothing_item_id: outfit.upper.id, role: "upper" });
  if (outfit.bottom) items.push({ clothing_item_id: outfit.bottom.id, role: "bottom" });
  if (outfit.footwear) items.push({ clothing_item_id: outfit.footwear.id, role: "footwear" });
  for (const acc of outfit.accessories) items.push({ clothing_item_id: acc.id, role: "accessory" });
  for (const layer of outfit.layering) items.push({ clothing_item_id: layer.id, role: "layering" });

  const descriptionParts = [outfit.why_it_works, outfit.colour_coordination].filter(Boolean);
  return {
    name: outfit.name,
    description: descriptionParts.join("\n\n") || null,
    occasion: occasion ?? null,
    tags,
    source: "ai",
    is_favourite: false,
    items,
  };
}
