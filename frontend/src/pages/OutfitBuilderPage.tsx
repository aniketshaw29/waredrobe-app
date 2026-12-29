import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shirt,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/EmptyState";
import { FormField } from "@/components/common/FormField";
import { ItemImage } from "@/components/common/ItemImage";
import { PageHeader } from "@/components/common/PageHeader";
import { OutfitItemTile } from "@/components/outfits/OutfitItemTile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAiStatus } from "@/hooks/useAiStatus";
import {
  LAYERING_SUBCATEGORIES,
  OCCASIONS,
  ROLE_CATEGORY,
  ROLE_LABELS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { ClothingItem, CompatibilityResponse, OutfitRole } from "@/types";

type SingleRole = "upper" | "bottom" | "footwear";

interface Selection {
  upper: number | null;
  bottom: number | null;
  footwear: number | null;
  accessories: number[];
  layering: number[];
}

const EMPTY_SELECTION: Selection = { upper: null, bottom: null, footwear: null, accessories: [], layering: [] };

const ROLE_TABS: { role: OutfitRole; hint: string }[] = [
  { role: "upper", hint: "Pick the top half of your look" },
  { role: "bottom", hint: "Trousers, jeans, shorts and more" },
  { role: "footwear", hint: "Shoes, sneakers, loafers or sandals" },
  { role: "accessory", hint: "Add as many finishing touches as you like" },
  { role: "layering", hint: "Optional jackets, blazers, knits and overshirts" },
];

const NO_OCCASION = "No occasion";
const OCCASION_OPTIONS = [NO_OCCASION, ...OCCASIONS];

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

function selectionItems(selection: Selection, byId: Map<number, ClothingItem>) {
  const pick = (id: number | null) => (id === null ? null : byId.get(id) ?? null);
  const upper = pick(selection.upper);
  const bottom = pick(selection.bottom);
  const footwear = pick(selection.footwear);
  const accessories = selection.accessories.map((id) => byId.get(id)).filter(Boolean) as ClothingItem[];
  const layering = selection.layering.map((id) => byId.get(id)).filter(Boolean) as ClothingItem[];
  return {
    upper,
    bottom,
    footwear,
    accessories,
    layering,
    ids: [
      ...(upper ? [upper.id] : []),
      ...(bottom ? [bottom.id] : []),
      ...(footwear ? [footwear.id] : []),
      ...accessories.map((item) => item.id),
      ...layering.map((item) => item.id),
    ],
  };
}

function RoleSlot({
  role,
  item,
  onPick,
  onRemove,
}: {
  role: SingleRole;
  item: ClothingItem | null;
  onPick: () => void;
  onRemove: () => void;
}) {
  if (!item) {
    return (
      <button
        type="button"
        onClick={onPick}
        className="group flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-secondary/30 px-2 text-center transition-colors hover:border-foreground/40 hover:bg-secondary/60"
      >
        <Plus className="h-4 w-4 text-muted-foreground transition-transform group-hover:scale-110" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {ROLE_LABELS[role]}
        </span>
      </button>
    );
  }
  return (
    <div className="relative min-w-0">
      <OutfitItemTile item={item} roleLabel={ROLE_LABELS[role]} variant="main" />
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${item.name} from ${ROLE_LABELS[role]}`}
        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-destructive hover:text-destructive-foreground"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

export function OutfitBuilderPage() {
  const { outfitId } = useParams();
  const navigate = useNavigate();
  const editingId = outfitId ? Number(outfitId) : null;
  const isEdit = editingId !== null;

  const { loading: aiLoading, configured } = useAiStatus();

  const [wardrobe, setWardrobe] = useState<ClothingItem[]>([]);
  const [loadingWardrobe, setLoadingWardrobe] = useState(true);
  const [wardrobeError, setWardrobeError] = useState<string | null>(null);

  const [loadingOutfit, setLoadingOutfit] = useState(isEdit);
  const [outfitError, setOutfitError] = useState<string | null>(null);

  const [activeRole, setActiveRole] = useState<OutfitRole>("upper");
  const [pickerSearch, setPickerSearch] = useState("");
  const [selection, setSelection] = useState<Selection>(EMPTY_SELECTION);

  const [name, setName] = useState("");
  const [occasion, setOccasion] = useState(NO_OCCASION);
  const [description, setDescription] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [isFavourite, setIsFavourite] = useState(false);
  const [source, setSource] = useState<"manual" | "ai">("manual");
  const [saving, setSaving] = useState(false);

  const [compat, setCompat] = useState<CompatibilityResponse | null>(null);
  const [compatLoading, setCompatLoading] = useState(false);
  const [compatError, setCompatError] = useState<string | null>(null);

  // ------------------------------------------------------------------
  // Load data
  // ------------------------------------------------------------------
  const loadWardrobe = useCallback(async () => {
    setLoadingWardrobe(true);
    setWardrobeError(null);
    try {
      setWardrobe(await api.getClothing({ sort: "recent" }));
    } catch (err) {
      setWardrobeError(err instanceof Error ? err.message : "Could not load your wardrobe");
    } finally {
      setLoadingWardrobe(false);
    }
  }, []);

  useEffect(() => {
    void loadWardrobe();
  }, [loadWardrobe]);

  useEffect(() => {
    if (editingId === null) {
      setLoadingOutfit(false);
      setOutfitError(null);
      return;
    }
    if (!Number.isFinite(editingId)) {
      setLoadingOutfit(false);
      setOutfitError("Invalid outfit reference.");
      return;
    }
    let active = true;
    setLoadingOutfit(true);
    setOutfitError(null);
    api
      .getOutfit(editingId)
      .then((outfit) => {
        if (!active) return;
        setName(outfit.name);
        setOccasion(outfit.occasion || NO_OCCASION);
        setDescription(outfit.description ?? "");
        setTagsInput((outfit.tags ?? []).join(", "));
        setIsFavourite(outfit.is_favourite);
        setSource(outfit.source === "ai" ? "ai" : "manual");
        const next: Selection = { upper: null, bottom: null, footwear: null, accessories: [], layering: [] };
        for (const entry of outfit.items) {
          if (entry.role === "upper") next.upper = entry.clothing_item_id;
          else if (entry.role === "bottom") next.bottom = entry.clothing_item_id;
          else if (entry.role === "footwear") next.footwear = entry.clothing_item_id;
          else if (entry.role === "accessory") next.accessories.push(entry.clothing_item_id);
          else if (entry.role === "layering") next.layering.push(entry.clothing_item_id);
        }
        setSelection(next);
      })
      .catch((err) => {
        if (active) setOutfitError(err instanceof Error ? err.message : "Could not load this outfit");
      })
      .finally(() => {
        if (active) setLoadingOutfit(false);
      });
    return () => {
      active = false;
    };
  }, [editingId]);

  const byId = useMemo(() => new Map(wardrobe.map((item) => [item.id, item])), [wardrobe]);
  const chosen = useMemo(() => selectionItems(selection, byId), [selection, byId]);
  const usedIds = useMemo(() => new Set(chosen.ids), [chosen]);

  const occasionOptions = useMemo(() => {
    const current = occasion && occasion !== NO_OCCASION ? occasion : null;
    if (current && !OCCASION_OPTIONS.includes(current)) return [NO_OCCASION, current, ...OCCASIONS];
    return OCCASION_OPTIONS;
  }, [occasion]);

  // Clear AI feedback whenever the outfit pieces change
  useEffect(() => {
    setCompat(null);
    setCompatError(null);
  }, [selection]);

  // ------------------------------------------------------------------
  // Picker items
  // ------------------------------------------------------------------
  const pickerItems = useMemo(() => {
    const category = ROLE_CATEGORY[activeRole];
    const query = pickerSearch.trim().toLowerCase();
    let items = wardrobe.filter((item) => item.category === category);
    if (activeRole === "layering") {
      items = items.filter((item) => item.subcategory !== null && LAYERING_SUBCATEGORIES.includes(item.subcategory));
    } else if (activeRole === "upper") {
      // Base layers first, layering pieces still selectable below them
      const rank = (item: ClothingItem) =>
        item.subcategory && LAYERING_SUBCATEGORIES.includes(item.subcategory) ? 1 : 0;
      items = [...items].sort((a, b) => rank(a) - rank(b));
    }
    if (query) {
      items = items.filter((item) =>
        [item.name, item.subcategory ?? "", item.primary_colour, item.brand ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(query)
      );
    }
    return items;
  }, [wardrobe, activeRole, pickerSearch]);

  const roleCounts = useMemo(() => {
    const counts: Record<OutfitRole, number> = { upper: 0, bottom: 0, footwear: 0, accessory: 0, layering: 0 };
    for (const item of wardrobe) {
      if (item.category === "Upper Wear") {
        counts.upper += 1;
        if (item.subcategory && LAYERING_SUBCATEGORIES.includes(item.subcategory)) counts.layering += 1;
      } else if (item.category === "Bottom Wear") counts.bottom += 1;
      else if (item.category === "Footwear") counts.footwear += 1;
      else if (item.category === "Accessories") counts.accessory += 1;
    }
    return counts;
  }, [wardrobe]);

  const isSelectedInRole = (itemId: number, role: OutfitRole): boolean => {
    if (role === "upper") return selection.upper === itemId;
    if (role === "bottom") return selection.bottom === itemId;
    if (role === "footwear") return selection.footwear === itemId;
    if (role === "accessory") return selection.accessories.includes(itemId);
    return selection.layering.includes(itemId);
  };

  const handlePick = (item: ClothingItem, role: OutfitRole) => {
    if (role === "upper" || role === "bottom" || role === "footwear") {
      setSelection((prev) => ({ ...prev, [role]: prev[role] === item.id ? null : item.id }));
      return;
    }
    if (role === "accessory") {
      setSelection((prev) => ({
        ...prev,
        accessories: prev.accessories.includes(item.id)
          ? prev.accessories.filter((id) => id !== item.id)
          : [...prev.accessories, item.id],
      }));
      return;
    }
    setSelection((prev) => {
      if (prev.layering.includes(item.id)) {
        return { ...prev, layering: prev.layering.filter((id) => id !== item.id) };
      }
      if (prev.layering.length >= 3) {
        toast.info("You can layer up to three pieces.");
        return prev;
      }
      return { ...prev, layering: [...prev.layering, item.id] };
    });
  };

  const removeFromSelection = (role: OutfitRole, itemId: number) => {
    if (role === "upper" || role === "bottom" || role === "footwear") {
      setSelection((prev) => ({ ...prev, [role]: prev[role] === itemId ? null : prev[role] }));
    } else if (role === "accessory") {
      setSelection((prev) => ({ ...prev, accessories: prev.accessories.filter((id) => id !== itemId) }));
    } else {
      setSelection((prev) => ({ ...prev, layering: prev.layering.filter((id) => id !== itemId) }));
    }
  };

  const handleClear = () => {
    setSelection(EMPTY_SELECTION);
    if (!isEdit) {
      setName("");
      setOccasion(NO_OCCASION);
      setDescription("");
      setTagsInput("");
    }
  };

  // ------------------------------------------------------------------
  // AI compatibility check
  // ------------------------------------------------------------------
  const handleCompatibility = async () => {
    if (chosen.ids.length < 2) {
      toast.info("Add at least two pieces to check compatibility.");
      return;
    }
    setCompatLoading(true);
    setCompatError(null);
    try {
      const result = await api.compatibility({
        item_ids: chosen.ids,
        occasion: occasion !== NO_OCCASION ? occasion : null,
      });
      setCompat(result);
    } catch (err) {
      setCompatError(err instanceof Error ? err.message : "Could not check compatibility");
    } finally {
      setCompatLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // Save
  // ------------------------------------------------------------------
  const trimmedName = name.trim();
  const canSave = trimmedName.length > 0 && chosen.ids.length > 0 && !saving;

  const handleSave = async () => {
    if (!trimmedName) {
      toast.error("Give your outfit a name.");
      return;
    }
    if (chosen.ids.length === 0) {
      toast.error("Add at least one piece to your outfit.");
      return;
    }
    setSaving(true);
    try {
      const items: { clothing_item_id: number; role: OutfitRole }[] = [
        ...(selection.upper !== null ? [{ clothing_item_id: selection.upper, role: "upper" as const }] : []),
        ...(selection.bottom !== null ? [{ clothing_item_id: selection.bottom, role: "bottom" as const }] : []),
        ...(selection.footwear !== null ? [{ clothing_item_id: selection.footwear, role: "footwear" as const }] : []),
        ...selection.accessories.map((id) => ({ clothing_item_id: id, role: "accessory" as const })),
        ...selection.layering.map((id) => ({ clothing_item_id: id, role: "layering" as const })),
      ];
      const payload = {
        name: trimmedName,
        description: description.trim() || null,
        occasion: occasion !== NO_OCCASION ? occasion : null,
        tags: parseTags(tagsInput),
        is_favourite: isFavourite,
        items,
      };
      if (isEdit && editingId !== null) {
        await api.updateOutfit(editingId, payload);
        toast.success(`“${trimmedName}” updated`);
      } else {
        await api.createOutfit({ ...payload, source });
        toast.success(`“${trimmedName}” saved to your outfits`);
      }
      navigate("/outfits");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save outfit");
      setSaving(false);
    }
  };

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------
  if (loadingOutfit) {
    return (
      <div>
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-4 h-10 w-64" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <Skeleton className="h-[420px] w-full rounded-lg" />
          <Skeleton className="h-[520px] w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (isEdit && outfitError) {
    return (
      <EmptyState
        icon={Shirt}
        title="Outfit not found"
        description={outfitError}
        action={
          <Button asChild variant="outline">
            <Link to="/outfits">
              <ArrowLeft className="h-4 w-4" /> Back to saved outfits
            </Link>
          </Button>
        }
      />
    );
  }

  const activeTab = ROLE_TABS.find((tab) => tab.role === activeRole) ?? ROLE_TABS[0];

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={isEdit ? "Edit outfit" : "Outfit builder"}
        title={isEdit ? "Refine your look" : "Compose a look by hand"}
        subtitle="Pick pieces role by role from your own wardrobe, preview the combination and save it when it feels right."
        actions={
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to="/outfits">
              <ArrowLeft className="h-4 w-4" /> Saved outfits
            </Link>
          </Button>
        }
      />

      {loadingWardrobe ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div>
            <Skeleton className="h-10 w-full max-w-md rounded-md" />
            <div className="mt-5 grid grid-cols-3 gap-4 sm:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <Skeleton key={index} className="aspect-[3/4] w-full rounded-lg bg-[#EFEDE8]" />
              ))}
            </div>
          </div>
          <Skeleton className="h-[560px] w-full rounded-lg" />
        </div>
      ) : wardrobeError ? (
        <EmptyState
          icon={TriangleAlert}
          title="Could not load your wardrobe"
          description={wardrobeError}
          action={
            <Button variant="outline" onClick={() => void loadWardrobe()}>
              Try again
            </Button>
          }
        />
      ) : wardrobe.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title="Add some pieces first"
          description="The outfit builder draws from your wardrobe. Add a few clothing items and come back to compose looks."
          action={
            <Button asChild>
              <Link to="/add">
                <Plus className="h-4 w-4" /> Add clothing
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          {/* --------------------------------------------------------- */}
          {/* Picker                                                     */}
          {/* --------------------------------------------------------- */}
          <div className="min-w-0">
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Outfit roles">
              {ROLE_TABS.map(({ role }) => {
                const active = role === activeRole;
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveRole(role);
                      setPickerSearch("");
                    }}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card text-foreground/75 hover:border-foreground/30 hover:text-foreground"
                    )}
                  >
                    {ROLE_LABELS[role]}
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-[10px] tabular-nums",
                        active ? "bg-background/20 text-background" : "bg-secondary text-muted-foreground"
                      )}
                    >
                      {roleCounts[role]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">{activeTab.hint}</p>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={pickerSearch}
                  onChange={(event) => setPickerSearch(event.target.value)}
                  placeholder={`Search ${ROLE_LABELS[activeRole].toLowerCase()}…`}
                  className="h-9 pl-8 text-sm"
                  aria-label="Search available pieces"
                />
              </div>
            </div>

            {pickerItems.length === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-border bg-card/50 px-6 py-12 text-center">
                <p className="font-display text-xl text-foreground">
                  {wardrobe.some((item) => item.category === ROLE_CATEGORY[activeRole])
                    ? "No pieces match that search"
                    : `No ${ROLE_LABELS[activeRole].toLowerCase()} pieces yet`}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                  {activeRole === "layering"
                    ? "Layering uses jackets, blazers, coats, hoodies, cardigans, sweaters and overshirts from your Upper Wear."
                    : `Add a piece to ${ROLE_LABELS[activeRole]} in your wardrobe and it will appear here.`}
                </p>
                {activeRole !== "layering" ? (
                  <Button asChild variant="outline" size="sm" className="mt-4">
                    <Link to="/add">
                      <Plus className="h-3.5 w-3.5" /> Add clothing
                    </Link>
                  </Button>
                ) : null}
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 xl:grid-cols-5">
                {pickerItems.map((item) => {
                  const selectedHere = isSelectedInRole(item.id, activeRole);
                  const usedElsewhere = usedIds.has(item.id) && !selectedHere;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handlePick(item, activeRole)}
                      aria-pressed={selectedHere}
                      title={
                        usedElsewhere
                          ? `${item.name} is already in this outfit`
                          : selectedHere
                            ? `Remove ${item.name}`
                            : `Add ${item.name}`
                      }
                      className={cn(
                        "group relative block rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                        usedElsewhere && "opacity-45"
                      )}
                    >
                      <div
                        className={cn(
                          "relative aspect-[3/4] overflow-hidden rounded-lg border bg-[#F3F1ED] transition-all",
                          selectedHere
                            ? "border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-background"
                            : "border-border/60 group-hover:border-foreground/30"
                        )}
                      >
                        <ItemImage
                          src={item.image_url}
                          alt={item.name}
                          imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                        {selectedHere ? (
                          <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background shadow-sm">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : null}
                        {usedElsewhere ? (
                          <span className="absolute inset-x-2 bottom-2 rounded-full bg-card/90 px-2 py-0.5 text-center text-[10px] font-medium text-foreground shadow-sm backdrop-blur">
                            In outfit
                          </span>
                        ) : null}
                        {item.subcategory && activeRole === "layering" ? (
                          <span className="absolute left-2 top-2 rounded-full bg-card/90 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-foreground/75 shadow-sm backdrop-blur">
                            {item.subcategory}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2 min-w-0">
                        <p className="truncate text-[13px] font-medium leading-tight text-foreground">{item.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {item.primary_colour}
                          {item.subcategory && activeRole !== "layering" ? ` · ${item.subcategory}` : ""}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* --------------------------------------------------------- */}
          {/* Preview panel                                              */}
          {/* --------------------------------------------------------- */}
          <aside className="surface lg:sticky lg:top-6">
            <div className="border-b border-border/70 px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="eyebrow text-[10px]">{isEdit ? "Editing" : "Preview"}</p>
                  <h2 className="mt-1 font-display text-[26px] leading-none tracking-tight">Your look</h2>
                </div>
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  {chosen.ids.length} {chosen.ids.length === 1 ? "piece" : "pieces"}
                </span>
              </div>
            </div>

            <div className="space-y-5 px-5 py-5">
              {/* Selected pieces */}
              <div>
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {(["upper", "bottom", "footwear"] as const).map((role) => (
                    <RoleSlot
                      key={role}
                      role={role}
                      item={chosen[role]}
                      onPick={() => {
                        setActiveRole(role);
                        setPickerSearch("");
                      }}
                      onRemove={() => chosen[role] && removeFromSelection(role, chosen[role]!.id)}
                    />
                  ))}
                </div>

                {chosen.layering.length > 0 ? (
                  <div className="mt-4">
                    <p className="eyebrow text-[10px]">Layering</p>
                    <div className="mt-2 grid grid-cols-3 gap-2.5 sm:gap-3">
                      {chosen.layering.map((item) => (
                        <div key={item.id} className="relative min-w-0">
                          <OutfitItemTile item={item} variant="small" />
                          <button
                            type="button"
                            onClick={() => removeFromSelection("layering", item.id)}
                            aria-label={`Remove ${item.name} from layering`}
                            className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-destructive hover:text-destructive-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {chosen.accessories.length > 0 ? (
                  <div className="mt-4">
                    <p className="eyebrow text-[10px]">Accessories</p>
                    <div className="mt-2 grid grid-cols-4 gap-2.5 sm:gap-3">
                      {chosen.accessories.map((item) => (
                        <div key={item.id} className="relative min-w-0">
                          <OutfitItemTile item={item} variant="small" />
                          <button
                            type="button"
                            onClick={() => removeFromSelection("accessory", item.id)}
                            aria-label={`Remove ${item.name} from accessories`}
                            className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-destructive hover:text-destructive-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {chosen.ids.length === 0 ? (
                  <p className="mt-4 rounded-md bg-secondary/50 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                    Nothing selected yet. Start with <span className="font-medium text-foreground">Upper wear</span> on
                    the left — you can add accessories and layering at any time.
                  </p>
                ) : null}
              </div>

              {/* Details */}
              <div className="space-y-3.5 border-t border-border/70 pt-5">
                <FormField label="Outfit name" htmlFor="outfit-name" required>
                  <Input
                    id="outfit-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="e.g. Friday smart casual"
                    maxLength={160}
                    autoComplete="off"
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Occasion" htmlFor="outfit-occasion">
                    <SimpleSelect
                      id="outfit-occasion"
                      value={occasion}
                      onValueChange={setOccasion}
                      options={occasionOptions}
                    />
                  </FormField>
                  <FormField label="Tags" htmlFor="outfit-tags" hint="Comma separated">
                    <Input
                      id="outfit-tags"
                      value={tagsInput}
                      onChange={(event) => setTagsInput(event.target.value)}
                      placeholder="work, winter"
                      autoComplete="off"
                    />
                  </FormField>
                </div>

                <FormField label="Notes" htmlFor="outfit-description" optional>
                  <Textarea
                    id="outfit-description"
                    rows={2}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="When to wear it, what works about it…"
                    maxLength={2000}
                    className="min-h-[64px] resize-y"
                  />
                </FormField>
              </div>

              {/* AI compatibility */}
              <div className="border-t border-border/70 pt-5">
                {!aiLoading && !configured ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Want a second opinion? Add a Gemini API key in{" "}
                    <Link to="/settings" className="font-medium text-foreground underline underline-offset-4">
                      Settings
                    </Link>{" "}
                    to check how well these pieces work together.
                  </p>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={chosen.ids.length < 2 || compatLoading}
                    onClick={() => void handleCompatibility()}
                  >
                    {compatLoading ? <Loader2 className="animate-spin" /> : <Sparkles />}
                    {compatLoading ? "Reviewing your look…" : "Check compatibility with AI"}
                  </Button>
                )}

                {chosen.ids.length < 2 && configured ? (
                  <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                    Add at least two pieces to use the AI check.
                  </p>
                ) : null}

                {compatError ? (
                  <p className="mt-3 flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {compatError}
                  </p>
                ) : null}

                {compat ? (
                  <div className="mt-3 space-y-3 rounded-lg border border-border/70 bg-secondary/30 p-4 text-sm">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full bg-foreground text-background">
                        <span className="text-sm font-semibold leading-none">{compat.score.toFixed(1)}</span>
                        <span className="text-[8px] uppercase tracking-wider text-background/70">/ 10</span>
                      </div>
                      <p className="pt-0.5 text-[13.5px] leading-relaxed text-foreground">{compat.verdict}</p>
                    </div>
                    {compat.colour_analysis ? (
                      <p className="text-[13px] leading-relaxed text-foreground/80">
                        <span className="font-medium text-foreground">Colour: </span>
                        {compat.colour_analysis}
                      </p>
                    ) : null}
                    {compat.style_analysis ? (
                      <p className="text-[13px] leading-relaxed text-foreground/80">
                        <span className="font-medium text-foreground">Style: </span>
                        {compat.style_analysis}
                      </p>
                    ) : null}
                    {compat.improvements.length > 0 ? (
                      <div>
                        <p className="eyebrow text-[10px]">Suggestions</p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-foreground/80 marker:text-muted-foreground">
                          {compat.improvements.map((tip, index) => (
                            <li key={index}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2 border-t border-border/70 pt-5">
                <Button type="button" size="lg" onClick={() => void handleSave()} disabled={!canSave}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />}
                  {saving ? "Saving…" : isEdit ? "Update outfit" : "Save outfit"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClear}
                  disabled={chosen.ids.length === 0 && !name && !description && !tagsInput}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Clear selection
                </Button>
                {chosen.ids.length > 0 ? (
                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                    Pieces are validated automatically — roles, duplicates and categories are checked before saving.
                  </p>
                ) : null}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
