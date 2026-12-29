import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Eye,
  Heart,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { FormField } from "@/components/common/FormField";
import { ItemImage } from "@/components/common/ItemImage";
import { PageHeader } from "@/components/common/PageHeader";
import { OutfitItemTile } from "@/components/outfits/OutfitItemTile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAiStatus } from "@/hooks/useAiStatus";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { OCCASIONS, OUTFIT_SORT_OPTIONS, ROLE_LABELS } from "@/lib/constants";
import { cn, formatRelative } from "@/lib/utils";
import { api } from "@/services/api";
import type { Outfit, OutfitRole, StylingAdviceResponse } from "@/types";

const NO_OCCASION = "No occasion";
const ROLE_ORDER: OutfitRole[] = ["upper", "layering", "bottom", "footwear", "accessory"];

function parseTags(value: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of value.split(",")) {
    const tag = raw.trim().replace(/\s+/g, " ");
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

function groupItems(outfit: Outfit): { role: OutfitRole; items: Outfit["items"] }[] {
  const groups: { role: OutfitRole; items: Outfit["items"] }[] = [];
  for (const role of ROLE_ORDER) {
    const items = outfit.items.filter((entry) => entry.role === role);
    if (items.length > 0) groups.push({ role, items });
  }
  // Unknown roles (future-proofing) still get displayed
  const known = new Set<string>(ROLE_ORDER);
  const rest = outfit.items.filter((entry) => !known.has(entry.role));
  if (rest.length > 0) groups.push({ role: "accessory", items: rest });
  return groups;
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
function OutfitCard({
  outfit,
  onToggleFavourite,
  onEdit,
  onView,
  onDelete,
  busy,
}: {
  outfit: Outfit;
  onToggleFavourite: () => void;
  onEdit: () => void;
  onView: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const groups = useMemo(() => groupItems(outfit), [outfit]);
  const heroItems = useMemo(
    () =>
      outfit.items
        .filter((entry) => entry.role === "upper" || entry.role === "bottom" || entry.role === "footwear")
        .slice(0, 3),
    [outfit.items]
  );
  const extraItems = outfit.items.filter(
    (entry) => entry.role !== "upper" && entry.role !== "bottom" && entry.role !== "footwear"
  );
  const previewItems = (heroItems.length > 0 ? heroItems : outfit.items).slice(0, 3);

  let layout = "grid-cols-3";
  if (previewItems.length === 1) layout = "grid-cols-1";
  else if (previewItems.length === 2) layout = "grid-cols-2";

  return (
    <article className="surface group flex flex-col overflow-hidden transition-shadow hover:shadow-soft">
      {/* Image collage */}
      <button
        type="button"
        onClick={onView}
        className="relative block bg-[#F3F1ED] p-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        aria-label={`View ${outfit.name}`}
      >
        {previewItems.length === 0 ? (
          <div className="flex aspect-[4/3] items-center justify-center text-muted-foreground">
            <Shirt className="h-8 w-8" />
          </div>
        ) : (
          <div className={cn("grid gap-2", layout)}>
            {previewItems.map((entry) => (
              <div
                key={entry.id}
                className={cn(
                  "relative overflow-hidden rounded-md border border-border/50 bg-card",
                  previewItems.length === 2 ? "aspect-[3/4]" : "aspect-[3/4]"
                )}
              >
                <ItemImage
                  src={entry.clothing_item.image_url}
                  alt={entry.clothing_item.name}
                  imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
            ))}
          </div>
        )}

        <div className="absolute left-5 top-5 flex flex-col gap-1.5">
          {outfit.source === "ai" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground/90 px-2.5 py-0.5 text-[10px] font-medium text-background shadow-sm backdrop-blur">
              <Sparkles className="h-2.5 w-2.5" /> AI styled
            </span>
          ) : null}
        </div>

        {extraItems.length > 0 ? (
          <div className="absolute bottom-5 right-5 flex items-center gap-1.5 rounded-full bg-card/90 px-2 py-1 text-[10px] font-medium text-foreground shadow-sm backdrop-blur">
            <span className="flex -space-x-1.5">
              {extraItems.slice(0, 3).map((entry) => (
                <img
                  key={entry.id}
                  src={entry.clothing_item.image_url}
                  alt=""
                  className="h-5 w-5 rounded-full border border-card object-cover"
                  loading="lazy"
                />
              ))}
            </span>
            +{extraItems.length} extra{extraItems.length > 1 ? "s" : ""}
          </div>
        ) : null}
      </button>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow text-[10px]">
              {outfit.occasion ?? "Any occasion"} · {outfit.items.length} {outfit.items.length === 1 ? "piece" : "pieces"}
            </p>
            <h3 className="mt-1 truncate font-display text-[24px] leading-tight tracking-tight text-foreground">
              {outfit.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onToggleFavourite}
            disabled={busy}
            aria-label={outfit.is_favourite ? "Remove from favourites" : "Add to favourites"}
            aria-pressed={outfit.is_favourite}
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-muted-foreground transition-colors hover:border-rose-200 hover:text-rose-600 disabled:opacity-60"
          >
            <Heart className={cn("h-4 w-4", outfit.is_favourite && "fill-rose-600 text-rose-600")} />
          </button>
        </div>

        {outfit.description ? (
          <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{outfit.description}</p>
        ) : null}

        {outfit.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {outfit.tags.slice(0, 4).map((tag) => (
              <Badge key={tag} variant="outline" className="font-normal">
                #{tag}
              </Badge>
            ))}
          </div>
        ) : null}

        <p className="mt-3 text-[11px] text-muted-foreground">Saved {formatRelative(outfit.created_at)}</p>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-4">
          <Button size="sm" className="h-8" onClick={onView}>
            <Eye className="h-3.5 w-3.5" /> View
          </Button>
          <Button asChild size="sm" variant="outline" className="h-8">
            <Link to={`/builder/${outfit.id}`}>
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Link>
          </Button>
          <Button size="sm" variant="ghost" className="h-8" onClick={onEdit}>
            Details
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-8 px-2 text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            aria-label={`Delete ${outfit.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        {groups.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            The pieces in this outfit were removed from your wardrobe.
          </p>
        ) : null}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export function SavedOutfitsPage() {
  const { configured } = useAiStatus();

  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 250);
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [sort, setSort] = useState<"recent" | "oldest" | "name">("recent");
  const [reloadToken, setReloadToken] = useState(0);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [viewing, setViewing] = useState<Outfit | null>(null);
  const [editing, setEditing] = useState<Outfit | null>(null);
  const [deleting, setDeleting] = useState<Outfit | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Edit-details form state
  const [editName, setEditName] = useState("");
  const [editOccasion, setEditOccasion] = useState(NO_OCCASION);
  const [editDescription, setEditDescription] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editFavourite, setEditFavourite] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  // AI styling advice (inside the view dialog)
  const [advice, setAdvice] = useState<StylingAdviceResponse | null>(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getOutfits({
        favourite: favouritesOnly || undefined,
        search: debouncedSearch.trim() || undefined,
        sort,
      })
      .then((data) => {
        if (active) setOutfits(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load your outfits");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [favouritesOnly, debouncedSearch, sort, reloadToken]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  const hasFilters = Boolean(debouncedSearch.trim() || favouritesOnly);

  // Keep the viewing dialog in sync with refreshed data
  useEffect(() => {
    if (!viewing) return;
    const fresh = outfits.find((entry) => entry.id === viewing.id);
    if (fresh && fresh !== viewing) setViewing(fresh);
  }, [outfits, viewing]);

  const handleToggleFavourite = async (outfit: Outfit) => {
    setBusyId(outfit.id);
    try {
      const updated = await api.toggleOutfitFavourite(outfit.id);
      setOutfits((prev) =>
        favouritesOnly
          ? prev.filter((entry) => entry.id !== outfit.id || updated.is_favourite).map((entry) => (entry.id === outfit.id ? updated : entry))
          : prev.map((entry) => (entry.id === outfit.id ? updated : entry))
      );
      toast.success(updated.is_favourite ? `“${updated.name}” added to favourites` : `Removed “${updated.name}” from favourites`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update favourite");
    } finally {
      setBusyId(null);
    }
  };

  const openView = (outfit: Outfit) => {
    setAdvice(null);
    setAdviceError(null);
    setViewing(outfit);
  };

  const openEdit = (outfit: Outfit) => {
    setEditName(outfit.name);
    setEditOccasion(outfit.occasion ?? NO_OCCASION);
    setEditDescription(outfit.description ?? "");
    setEditTags((outfit.tags ?? []).join(", "));
    setEditFavourite(outfit.is_favourite);
    setEditing(outfit);
  };

  const handleEditSave = async () => {
    if (!editing) return;
    const name = editName.trim();
    if (!name) {
      toast.error("Give your outfit a name.");
      return;
    }
    setEditSaving(true);
    try {
      const updated = await api.updateOutfit(editing.id, {
        name,
        occasion: editOccasion === NO_OCCASION ? null : editOccasion,
        description: editDescription.trim() || null,
        tags: parseTags(editTags),
        is_favourite: editFavourite,
      });
      setOutfits((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
      setViewing((prev) => (prev && prev.id === updated.id ? updated : prev));
      setEditing(null);
      toast.success(`“${updated.name}” updated`);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update outfit");
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteOutfit(deleting.id);
      toast.success(`“${deleting.name}” deleted`);
      setOutfits((prev) => prev.filter((entry) => entry.id !== deleting.id));
      if (viewing?.id === deleting.id) setViewing(null);
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete outfit");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleGetAdvice = async () => {
    if (!viewing || viewing.items.length === 0) return;
    setAdviceLoading(true);
    setAdviceError(null);
    try {
      const result = await api.stylingAdvice({
        item_ids: viewing.items.map((entry) => entry.clothing_item_id),
        occasion: viewing.occasion ?? null,
        name: viewing.name,
      });
      setAdvice(result);
    } catch (err) {
      setAdviceError(err instanceof Error ? err.message : "Could not get styling advice");
    } finally {
      setAdviceLoading(false);
    }
  };

  const editOccasionOptions = useMemo(() => {
    const value = editing?.occasion;
    if (value && !OCCASIONS.includes(value)) return [NO_OCCASION, value, ...OCCASIONS];
    return [NO_OCCASION, ...OCCASIONS];
  }, [editing]);

  const viewingGroups = useMemo(() => (viewing ? groupItems(viewing) : []), [viewing]);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Collection"
        title="Saved Outfits"
        subtitle="Your curated looks — from quick AI suggestions to outfits you've composed by hand. Favourite them, refine them and come back whenever you need inspiration."
        actions={
          <Button asChild size="sm" className="h-9">
            <Link to="/builder">
              <Plus className="h-4 w-4" /> Build an outfit
            </Link>
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search outfits…"
            className="pl-9"
            aria-label="Search saved outfits"
          />
        </div>

        <button
          type="button"
          onClick={() => setFavouritesOnly((prev) => !prev)}
          aria-pressed={favouritesOnly}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors",
            favouritesOnly
              ? "border-foreground bg-foreground text-background"
              : "border-input bg-card text-foreground hover:bg-accent"
          )}
        >
          <Heart className={cn("h-4 w-4", favouritesOnly && "fill-current")} /> Favourites
        </button>

        <div className="w-full sm:ml-auto sm:w-48">
          <SimpleSelect
            value={sort}
            onValueChange={(value) => setSort(value as "recent" | "oldest" | "name")}
            options={OUTFIT_SORT_OPTIONS}
            ariaLabel="Sort outfits"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="surface overflow-hidden p-3">
              <Skeleton className="aspect-[4/3] w-full rounded-md bg-[#EFEDE8]" />
              <div className="p-3">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="mt-2.5 h-6 w-2/3" />
                <Skeleton className="mt-4 h-4 w-full" />
                <Skeleton className="mt-5 h-8 w-40" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={TriangleAlert}
          title="We couldn't load your outfits"
          description={error}
          action={
            <Button variant="outline" onClick={refresh}>
              Try again
            </Button>
          }
        />
      ) : outfits.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={Search}
            title="No outfits match"
            description="Try a different search or switch off the favourites filter."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setFavouritesOnly(false);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Layers}
            title="No saved outfits yet"
            description="Compose a look by hand in the Outfit Builder, or let the AI Stylist suggest complete outfits from your wardrobe and save your favourites here."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button asChild>
                  <Link to="/builder">
                    <Plus className="h-4 w-4" /> Build an outfit
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/stylist">
                    <Wand2 className="h-4 w-4" /> Ask the stylist
                  </Link>
                </Button>
              </div>
            }
          />
        )
      ) : (
        <>
          <p className="mb-4 text-xs text-muted-foreground">
            {outfits.length} {outfits.length === 1 ? "outfit" : "outfits"}
            {hasFilters ? " matching your filters" : ""}
          </p>
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {outfits.map((outfit, index) => (
              <div
                key={outfit.id}
                className="animate-fade-in"
                style={{ animationDelay: `${Math.min(index, 9) * 30}ms` }}
              >
                <OutfitCard
                  outfit={outfit}
                  busy={busyId === outfit.id}
                  onToggleFavourite={() => void handleToggleFavourite(outfit)}
                  onEdit={() => openEdit(outfit)}
                  onView={() => openView(outfit)}
                  onDelete={() => setDeleting(outfit)}
                />
              </div>
            ))}
          </div>
        </>
      )}

      {/* ----------------------------------------------------------------- */}
      {/* View outfit dialog                                                 */}
      {/* ----------------------------------------------------------------- */}
      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl p-0">
          {viewing ? (
            <div className="max-h-[88vh] overflow-y-auto p-5 sm:p-6">
              <DialogHeader className="pr-8">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="eyebrow text-[10px]">{viewing.occasion ?? "Any occasion"}</p>
                  {viewing.source === "ai" ? (
                    <Badge className="gap-1 bg-foreground text-background hover:bg-foreground">
                      <Sparkles className="h-2.5 w-2.5" /> AI styled
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="font-normal">
                      Hand-built
                    </Badge>
                  )}
                  {viewing.is_favourite ? (
                    <Badge variant="outline" className="gap-1 font-normal">
                      <Heart className="h-2.5 w-2.5 fill-rose-600 text-rose-600" /> Favourite
                    </Badge>
                  ) : null}
                </div>
                <DialogTitle className="mt-1.5 text-3xl">{viewing.name}</DialogTitle>
                {viewing.description ? (
                  <DialogDescription className="whitespace-pre-wrap leading-relaxed">{viewing.description}</DialogDescription>
                ) : null}
              </DialogHeader>

              {viewing.tags.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {viewing.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="font-normal">
                      #{tag}
                    </Badge>
                  ))}
                </div>
              ) : null}

              {viewingGroups.length === 0 ? (
                <p className="mt-5 rounded-md bg-secondary/60 px-4 py-3 text-sm text-muted-foreground">
                  The pieces in this outfit are no longer in your wardrobe.
                </p>
              ) : (
                <div className="mt-5 space-y-5">
                  {viewingGroups.map((group) => (
                    <div key={group.role}>
                      <p className="eyebrow text-[10px]">{ROLE_LABELS[group.role] ?? "Pieces"}</p>
                      <div
                        className={cn(
                          "mt-2.5 grid gap-3",
                          group.role === "accessory" ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-3"
                        )}
                      >
                        {group.items.map((entry) => (
                          <OutfitItemTile
                            key={entry.id}
                            item={entry.clothing_item}
                            variant={group.role === "accessory" ? "small" : "main"}
                            roleLabel={group.role === "accessory" || group.role === "layering" ? ROLE_LABELS[group.role] : undefined}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Styling advice */}
              <div className="mt-6 border-t border-border/70 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Sparkles className="h-4 w-4 text-muted-foreground" /> Styling advice
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {configured
                        ? "Get practical tips from the stylist on how to wear this look well."
                        : "Add a Gemini API key in Settings to unlock styling advice."}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9"
                    disabled={!configured || adviceLoading || viewing.items.length === 0}
                    onClick={() => void handleGetAdvice()}
                  >
                    {adviceLoading ? <Loader2 className="animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {adviceLoading ? "Thinking…" : advice ? "Refresh advice" : "Get styling advice"}
                  </Button>
                </div>

                {adviceError ? (
                  <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{adviceError}</p>
                ) : null}

                {advice ? (
                  <div className="mt-4 space-y-3 rounded-lg border border-border/70 bg-secondary/30 p-4">
                    <p className="text-sm leading-relaxed text-foreground/90">{advice.advice}</p>
                    {advice.tips.length > 0 ? (
                      <ul className="list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed text-foreground/80 marker:text-muted-foreground">
                        {advice.tips.map((tip, index) => (
                          <li key={index}>{tip}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <DialogFooter className="mt-6 border-t border-border/70 pt-5">
                <Button variant="outline" size="sm" className="h-9" onClick={() => setDeleting(viewing)}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
                <Button variant="outline" size="sm" className="h-9" onClick={() => openEdit(viewing)}>
                  Edit details
                </Button>
                <Button asChild size="sm" className="h-9">
                  <Link to={`/builder/${viewing.id}`}>
                    <Pencil className="h-3.5 w-3.5" /> Edit outfit
                  </Link>
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ----------------------------------------------------------------- */}
      {/* Edit details dialog                                                */}
      {/* ----------------------------------------------------------------- */}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && !editSaving && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit outfit details</DialogTitle>
            <DialogDescription>
              Rename the look, set its occasion or add tags. To change the pieces themselves, use “Edit outfit”.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <FormField label="Outfit name" htmlFor="edit-outfit-name" required>
              <Input
                id="edit-outfit-name"
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                maxLength={160}
                autoComplete="off"
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Occasion" htmlFor="edit-outfit-occasion">
                <SimpleSelect
                  id="edit-outfit-occasion"
                  value={editOccasion}
                  onValueChange={setEditOccasion}
                  options={editOccasionOptions}
                />
              </FormField>
              <FormField label="Tags" htmlFor="edit-outfit-tags" hint="Comma separated">
                <Input
                  id="edit-outfit-tags"
                  value={editTags}
                  onChange={(event) => setEditTags(event.target.value)}
                  placeholder="work, winter"
                  autoComplete="off"
                />
              </FormField>
            </div>

            <FormField label="Description" htmlFor="edit-outfit-description" optional>
              <Textarea
                id="edit-outfit-description"
                rows={3}
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                maxLength={2000}
                className="min-h-[80px] resize-y"
              />
            </FormField>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border/70 bg-secondary/30 px-3.5 py-3">
              <span className="flex items-center gap-2 text-sm text-foreground">
                <Heart className={cn("h-4 w-4", editFavourite && "fill-rose-600 text-rose-600")} /> Favourite this outfit
              </span>
              <input
                type="checkbox"
                className="h-4 w-4 accent-foreground"
                checked={editFavourite}
                onChange={(event) => setEditFavourite(event.target.checked)}
              />
            </label>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={editSaving}>
              Cancel
            </Button>
            <Button onClick={() => void handleEditSave()} disabled={editSaving || !editName.trim()}>
              {editSaving ? <Loader2 className="animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !deleteBusy && setDeleting(null)}
        title={deleting ? `Delete “${deleting.name}”?` : "Delete outfit?"}
        description="This removes the saved outfit from your collection. The clothing items themselves stay in your wardrobe."
        confirmLabel="Delete outfit"
        destructive
        loading={deleteBusy}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
