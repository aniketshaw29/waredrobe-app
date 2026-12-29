import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Footprints,
  Heart,
  Layers,
  Plus,
  Settings2,
  Shirt,
  Sparkles,
  Tag,
  TriangleAlert,
  Wand2,
  Watch,
} from "lucide-react";
import { toast } from "sonner";

import { ClothingCard } from "@/components/clothing/ClothingCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ItemImage } from "@/components/common/ItemImage";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAiStatus } from "@/hooks/useAiStatus";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { ClothingItem, Outfit, WardrobeStats } from "@/types";

const CATEGORY_META: Record<string, { icon: React.ComponentType<{ className?: string }>; copy: string }> = {
  "Upper Wear": { icon: Shirt, copy: "Tees, shirts, knits & layers" },
  "Bottom Wear": { icon: Layers, copy: "Jeans, trousers & shorts" },
  Footwear: { icon: Footprints, copy: "Sneakers, formals & sandals" },
  Accessories: { icon: Watch, copy: "Watches, belts & finishing touches" },
};

function categoryHref(category: string) {
  return `/wardrobe?category=${encodeURIComponent(category)}`;
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  hint?: string;
  tone?: "default" | "rose";
}) {
  return (
    <div className="surface flex items-start justify-between gap-3 p-4 sm:p-5">
      <div>
        <p className="eyebrow text-[10px]">{label}</p>
        <p className="mt-2 font-display text-[40px] leading-none tracking-tight text-foreground">{value}</p>
        {hint ? <p className="mt-2 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
          tone === "rose" ? "bg-rose-50 text-rose-600" : "bg-secondary text-foreground/70"
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
    </div>
  );
}

function OutfitMiniCard({ outfit }: { outfit: Outfit }) {
  const main = outfit.items
    .filter((entry) => ["upper", "bottom", "footwear"].includes(entry.role))
    .slice(0, 3);
  const preview = (main.length > 0 ? main : outfit.items).slice(0, 3);
  return (
    <Link
      to="/outfits"
      className="group flex items-center gap-3 rounded-lg border border-border/70 bg-card p-2.5 transition-all hover:border-foreground/25 hover:shadow-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex shrink-0 -space-x-2.5">
        {preview.length === 0 ? (
          <div className="flex h-14 w-14 items-center justify-center rounded-md bg-[#F3F1ED] text-muted-foreground">
            <Shirt className="h-5 w-5" />
          </div>
        ) : (
          preview.map((entry, index) => (
            <div
              key={entry.id}
              className="relative h-14 w-12 overflow-hidden rounded-md border-2 border-card bg-[#F3F1ED] shadow-sm"
              style={{ zIndex: preview.length - index }}
            >
              <ItemImage
                src={entry.clothing_item.image_url}
                alt={entry.clothing_item.name}
                imgClassName="transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          ))
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{outfit.name}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {outfit.occasion ?? "Any occasion"} · {outfit.items.length} {outfit.items.length === 1 ? "piece" : "pieces"}
        </p>
        {outfit.tags.length > 0 ? (
          <p className="mt-1 truncate text-[11px] text-muted-foreground/80">
            {outfit.tags.slice(0, 3).map((tag) => `#${tag}`).join("  ")}
          </p>
        ) : null}
      </div>
      <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

export function DashboardPage() {
  const { configured } = useAiStatus();
  const [stats, setStats] = useState<WardrobeStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await api.getStats());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your wardrobe overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleFavourite = useCallback(
    async (item: ClothingItem) => {
      try {
        const updated = await api.toggleClothingFavourite(item.id);
        setStats((prev) => {
          if (!prev) return prev;
          const delta = updated.is_favourite ? 1 : -1;
          return {
            ...prev,
            favourites: Math.max(0, prev.favourites + delta),
            recently_added: prev.recently_added.map((entry) =>
              entry.id === updated.id ? { ...entry, is_favourite: updated.is_favourite } : entry
            ),
          };
        });
        toast.success(updated.is_favourite ? `“${updated.name}” added to favourites` : `Removed “${updated.name}” from favourites`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update favourite");
      }
    },
    []
  );

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Overview"
        title="Your wardrobe, at a glance"
        subtitle="A private edit of everything you own — plus the looks you've saved and the pieces you reach for most."
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9">
              <Link to="/stylist">
                <Wand2 className="h-4 w-4" /> Ask the stylist
              </Link>
            </Button>
            <Button asChild size="sm" className="h-9">
              <Link to="/add">
                <Plus className="h-4 w-4" /> Add clothing
              </Link>
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[124px] w-full rounded-lg" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <Skeleton className="h-[320px] w-full rounded-lg" />
            <Skeleton className="h-[320px] w-full rounded-lg" />
          </div>
        </div>
      ) : error || !stats ? (
        <EmptyState
          icon={TriangleAlert}
          title="We couldn't load your overview"
          description={error ?? "Something went wrong while gathering your wardrobe stats."}
          action={
            <Button variant="outline" onClick={() => void load()}>
              Try again
            </Button>
          }
        />
      ) : stats.total === 0 && stats.total_outfits === 0 ? (
        /* --------------------------------------------------------------- */
        /* First-run onboarding                                            */
        /* --------------------------------------------------------------- */
        <div className="surface overflow-hidden">
          <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
            <div>
              <p className="eyebrow">Welcome to Vestiaire</p>
              <h2 className="mt-3 font-display text-[38px] leading-[1.05] tracking-tight sm:text-[46px]">
                Your personal wardrobe,
                <br />
                beautifully organised.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
                Start by photographing a few pieces. Vestiaire catalogues them, lets you filter and search
                effortlessly, and can even style complete outfits from what you already own.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button asChild size="lg">
                  <Link to="/add">
                    <Plus className="h-4 w-4" /> Add your first piece
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link to="/settings">
                    <Settings2 className="h-4 w-4" /> Set up AI stylist
                  </Link>
                </Button>
              </div>
            </div>

            <ol className="space-y-3">
              {[
                {
                  step: "01",
                  title: "Add your clothing",
                  copy: "Snap a photo, add a few details — or let AI suggest attributes for you to review.",
                  to: "/add",
                  action: "Add a piece",
                },
                {
                  step: "02",
                  title: "Build or ask for outfits",
                  copy: configured
                    ? "Compose looks by hand in the builder, or brief the AI stylist for instant ideas."
                    : "Compose looks by hand in the builder, or connect a Gemini key for AI styling.",
                  to: "/stylist",
                  action: "Open stylist",
                },
                {
                  step: "03",
                  title: "Save your favourites",
                  copy: "Keep the looks that work and revisit them whenever you need inspiration.",
                  to: "/outfits",
                  action: "Saved outfits",
                },
              ].map((entry) => (
                <li key={entry.step} className="flex items-start gap-4 rounded-lg border border-border/70 bg-card p-4">
                  <span className="font-display text-2xl leading-none text-muted-foreground/70">{entry.step}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{entry.title}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{entry.copy}</p>
                  </div>
                  <Link
                    to={entry.to}
                    className="mt-0.5 shrink-0 text-xs font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {entry.action}
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Stat strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Shirt} label="Total pieces" value={stats.total} hint="In your wardrobe" />
            <StatCard icon={Heart} label="Favourites" value={stats.favourites} hint="Pieces you love most" tone="rose" />
            <StatCard
              icon={Bookmark}
              label="Saved outfits"
              value={stats.total_outfits}
              hint={`${stats.favourite_outfit_count} favourite${stats.favourite_outfit_count === 1 ? "" : "s"}`}
            />
            <StatCard
              icon={Sparkles}
              label="AI stylist"
              value={configured ? 1 : 0}
              hint={configured ? "Connected and ready" : "Add a Gemini key in Settings"}
            />
          </div>

          {/* Breakdown + favourites */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <section className="surface p-5 sm:p-6">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow text-[10px]">Wardrobe composition</p>
                  <h2 className="mt-1.5 font-display text-[28px] leading-none tracking-tight">By category</h2>
                </div>
                <Link
                  to="/wardrobe"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  View wardrobe <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {stats.category_breakdown.map((entry) => {
                  const meta = CATEGORY_META[entry.category];
                  const Icon = meta?.icon ?? Tag;
                  const max = Math.max(1, ...stats.category_breakdown.map((c) => c.count));
                  const pct = Math.round((entry.count / max) * 100);
                  return (
                    <Link
                      key={entry.category}
                      to={categoryHref(entry.category)}
                      className="group rounded-lg border border-border/70 bg-card p-4 transition-all hover:border-foreground/25 hover:shadow-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground/75">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-[13px] font-medium leading-tight text-foreground">{entry.category}</p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">{meta?.copy ?? "Custom category"}</p>
                          </div>
                        </div>
                        <span className="font-display text-[28px] leading-none text-foreground">{entry.count}</span>
                      </div>
                      <div className="mt-3.5 h-1 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-foreground/80 transition-all duration-500"
                          style={{ width: `${entry.count === 0 ? 0 : Math.max(pct, 6)}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>

            <section className="surface flex flex-col p-5 sm:p-6">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow text-[10px]">Signature looks</p>
                  <h2 className="mt-1.5 font-display text-[28px] leading-none tracking-tight">Favourite outfits</h2>
                </div>
                <Link
                  to="/outfits"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  All outfits <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {stats.favourite_outfits.length === 0 ? (
                <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/20 px-5 py-8 text-center">
                  <Heart className="h-5 w-5 text-muted-foreground" />
                  <p className="mt-3 font-display text-xl leading-tight">No favourites yet</p>
                  <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-muted-foreground">
                    Tap the heart on any saved outfit and your go-to looks will be collected here.
                  </p>
                  {stats.total_outfits === 0 ? (
                    <Button asChild variant="outline" size="sm" className="mt-4">
                      <Link to="/builder">
                        <Layers className="h-3.5 w-3.5" /> Build your first outfit
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="mt-5 space-y-2.5">
                  {stats.favourite_outfits.map((outfit) => (
                    <OutfitMiniCard key={outfit.id} outfit={outfit} />
                  ))}
                </div>
              )}

              {/* Quick prompts */}
              <div className="mt-auto grid grid-cols-2 gap-2.5 pt-5">
                <Link
                  to="/stylist"
                  className="group rounded-lg border border-border/70 bg-secondary/30 p-3 transition-colors hover:bg-secondary/60"
                >
                  <Wand2 className="h-4 w-4 text-foreground/70" />
                  <p className="mt-2 text-xs font-medium text-foreground">Style an occasion</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {configured ? "AI looks from your closet" : "Connect Gemini to enable"}
                  </p>
                </Link>
                <Link
                  to="/builder"
                  className="group rounded-lg border border-border/70 bg-secondary/30 p-3 transition-colors hover:bg-secondary/60"
                >
                  <Layers className="h-4 w-4 text-foreground/70" />
                  <p className="mt-2 text-xs font-medium text-foreground">Compose by hand</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">Mix and match pieces</p>
                </Link>
              </div>
            </section>
          </div>

          {/* Recently added */}
          <section>
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow text-[10px]">Newest in your closet</p>
                <h2 className="mt-1.5 font-display text-[28px] leading-none tracking-tight">Recently added</h2>
              </div>
              <Link
                to="/wardrobe"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                See all {stats.total} pieces <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {stats.recently_added.length === 0 ? (
              <EmptyState
                icon={Shirt}
                title="Nothing added yet"
                description="Photograph your first piece to see it here."
                action={
                  <Button asChild>
                    <Link to="/add">
                      <Plus className="h-4 w-4" /> Add clothing
                    </Link>
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
                {stats.recently_added.map((item) => (
                  <ClothingCard key={item.id} item={item} onToggleFavourite={handleToggleFavourite} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
