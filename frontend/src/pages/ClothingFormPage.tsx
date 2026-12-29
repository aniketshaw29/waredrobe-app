import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Loader2,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";

import { CategoryManagerDialog } from "@/components/clothing/CategoryManagerDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { FormField } from "@/components/common/FormField";
import { ItemImage } from "@/components/common/ItemImage";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAiStatus } from "@/hooks/useAiStatus";
import { useCategories } from "@/hooks/useCategories";
import {
  COLOURS,
  FITS,
  PATTERNS,
  SEASONS,
  SLEEVE_TYPES,
  STYLES,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { ClothingAnalysis, ClothingItem, ClothingPayload } from "@/types";

const NONE = "__none__";
const ACCEPTED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

interface FormState {
  name: string;
  category: string;
  subcategory: string;
  primary_colour: string;
  secondary_colour: string;
  pattern: string;
  style: string;
  fabric: string;
  fit: string;
  sleeve_type: string;
  season: string;
  brand: string;
  purchase_price: string;
  purchase_date: string;
  notes: string;
  is_favourite: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  category: "",
  subcategory: "",
  primary_colour: "",
  secondary_colour: "",
  pattern: "",
  style: "",
  fabric: "",
  fit: "",
  sleeve_type: "",
  season: "",
  brand: "",
  purchase_price: "",
  purchase_date: "",
  notes: "",
  is_favourite: false,
};

function itemToForm(item: ClothingItem): FormState {
  return {
    name: item.name,
    category: item.category,
    subcategory: item.subcategory ?? "",
    primary_colour: item.primary_colour,
    secondary_colour: item.secondary_colour ?? "",
    pattern: item.pattern ?? "",
    style: item.style ?? "",
    fabric: item.fabric ?? "",
    fit: item.fit ?? "",
    sleeve_type: item.sleeve_type ?? "",
    season: item.season ?? "",
    brand: item.brand ?? "",
    purchase_price: item.purchase_price !== null && item.purchase_price !== undefined ? String(item.purchase_price) : "",
    purchase_date: item.purchase_date ?? "",
    notes: item.notes ?? "",
    is_favourite: item.is_favourite,
  };
}

function withCurrent(options: string[], current: string): string[] {
  if (!current || options.includes(current)) return options;
  return [current, ...options];
}

function canonical(value: string | null | undefined, options: string[]): string | null {
  if (!value) return null;
  const cleaned = value.trim().toLowerCase();
  return options.find((option) => option.toLowerCase() === cleaned) ?? null;
}

function FieldBadge({ active }: { active?: boolean }) {
  if (!active) return null;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
      <Sparkles className="h-2.5 w-2.5" /> AI
    </span>
  );
}

interface ClothingFormPageProps {
  mode: "create" | "edit";
}

export function ClothingFormPage({ mode }: ClothingFormPageProps) {
  const navigate = useNavigate();
  const { id } = useParams();
  const itemId = Number(id);

  const { categories, loading: categoriesLoading, reload: reloadCategories } = useCategories();
  const { configured: aiConfigured } = useAiStatus();

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadingItem, setLoadingItem] = useState(mode === "edit");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [existingItem, setExistingItem] = useState<ClothingItem | null>(null);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [maxUploadMb, setMaxUploadMb] = useState(10);

  const [managerOpen, setManagerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // AI analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiFields, setAiFields] = useState<Set<string>>(new Set());
  const [aiError, setAiError] = useState<string | null>(null);

  // Load settings (upload limit) and existing item in edit mode
  useEffect(() => {
    api
      .getSettings()
      .then((s) => setMaxUploadMb(s.max_upload_mb || 10))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (mode !== "edit") return;
    if (!Number.isFinite(itemId)) {
      setLoadError("Invalid item.");
      setLoadingItem(false);
      return;
    }
    let active = true;
    setLoadingItem(true);
    api
      .getClothingItem(itemId)
      .then((item) => {
        if (!active) return;
        setExistingItem(item);
        setForm(itemToForm(item));
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Could not load this item");
      })
      .finally(() => {
        if (active) setLoadingItem(false);
      });
    return () => {
      active = false;
    };
  }, [mode, itemId]);

  // Manage preview URL lifecycle
  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  // If a selected category disappears after category management, reset it
  useEffect(() => {
    if (!form.category || categoriesLoading) return;
    if (!categories.some((c) => c.name === form.category)) {
      setForm((prev) => ({ ...prev, category: "", subcategory: "" }));
    }
  }, [categories, categoriesLoading, form.category]);

  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key as string]) return prev;
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  }, []);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.name === form.category) ?? null,
    [categories, form.category]
  );

  const subcategoryNames = useMemo(
    () => selectedCategory?.children.map((child) => child.name) ?? [],
    [selectedCategory]
  );

  const handleCategoryChange = (value: string) => {
    setForm((prev) => ({ ...prev, category: value, subcategory: "" }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.category;
      delete next.subcategory;
      return next;
    });
  };

  const acceptFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!ACCEPTED_TYPES.includes(file.type.toLowerCase())) {
        setImageError("Please choose a JPG, PNG or WebP image.");
        return;
      }
      if (file.size > maxUploadMb * 1024 * 1024) {
        setImageError(`That image is larger than ${maxUploadMb} MB. Try a smaller photo.`);
        return;
      }
      setImageError(null);
      setImageFile(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [maxUploadMb]
  );

  const handleAnalyze = async () => {
    if (!imageFile) {
      toast.error("Add a photo first, then let AI analyse it.");
      return;
    }
    setAnalyzing(true);
    setAiError(null);
    setAiSummary(null);
    try {
      const response = await api.analyzeClothing(imageFile);
      const analysis: ClothingAnalysis = response.analysis;
      const updates: Partial<FormState> = {};
      const appliedLabels: string[] = [];
      const appliedKeys = new Set<string>();

      const apply = (key: keyof FormState, value: string | null | undefined, label: string) => {
        if (value === null || value === undefined || value === "") return;
        (updates as Record<string, unknown>)[key] = value;
        appliedLabels.push(`${label} → ${value}`);
        appliedKeys.add(key);
      };

      let newCategory: string | null = null;
      if (analysis.category) {
        const cat = canonical(analysis.category, categories.map((c) => c.name));
        if (cat) {
          newCategory = cat;
          apply("category", cat, "Category");
        }
      }
      if (analysis.subcategory) {
        const catName = newCategory ?? form.category;
        const cat = categories.find((c) => c.name === catName);
        const sub = cat ? canonical(analysis.subcategory, cat.children.map((c) => c.name)) : null;
        if (sub) apply("subcategory", sub, "Subcategory");
        else if (newCategory) updates.subcategory = "";
      } else if (newCategory && newCategory !== form.category) {
        updates.subcategory = "";
      }

      apply("primary_colour", canonical(analysis.primary_colour, COLOURS), "Primary colour");
      apply("secondary_colour", canonical(analysis.secondary_colour, COLOURS), "Secondary colour");
      apply("pattern", canonical(analysis.pattern, PATTERNS), "Pattern");
      apply("style", canonical(analysis.style, STYLES), "Style");
      apply("fit", canonical(analysis.fit, FITS), "Fit");
      apply("sleeve_type", canonical(analysis.sleeve_type, SLEEVE_TYPES), "Sleeve type");
      if (analysis.fabric && !form.fabric) apply("fabric", analysis.fabric.trim(), "Fabric");
      if (analysis.suggested_name && !form.name.trim()) {
        apply("name", analysis.suggested_name.trim(), "Name");
      }

      if (appliedLabels.length === 0) {
        setAiSummary(null);
        setAiError("AI couldn't confidently identify any attributes from this photo. Please fill them in manually.");
        setAiFields(new Set());
      } else {
        setForm((prev) => ({ ...prev, ...updates }));
        setErrors((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(updates)) delete next[key];
          return next;
        });
        setAiFields(appliedKeys);
        setAiSummary(appliedLabels.join("  ·  "));
        toast.success(`AI suggested ${appliedLabels.length} ${appliedLabels.length === 1 ? "attribute" : "attributes"} — review before saving`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI analysis failed";
      setAiError(message);
      toast.error(message);
    } finally {
      setAnalyzing(false);
    }
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (mode === "create" && !imageFile) next.image = "Please add a photo of this item.";
    if (!form.name.trim()) next.name = "Give this piece a name.";
    if (!form.category) next.category = "Choose a main category.";
    if (!form.primary_colour) next.primary_colour = "Choose the primary colour.";
    if (form.purchase_price.trim()) {
      const price = Number(form.purchase_price);
      if (!Number.isFinite(price) || price < 0) next.purchase_price = "Enter a valid positive amount.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error(Object.values(next)[0]);
      return false;
    }
    return true;
  };

  const buildPayload = (): ClothingPayload => ({
    name: form.name.trim(),
    category: form.category,
    subcategory: form.subcategory || null,
    primary_colour: form.primary_colour,
    secondary_colour: form.secondary_colour || null,
    pattern: form.pattern || null,
    style: form.style || null,
    fabric: form.fabric.trim() || null,
    fit: form.fit || null,
    sleeve_type: form.sleeve_type || null,
    season: form.season || null,
    brand: form.brand.trim() || null,
    purchase_price: form.purchase_price.trim() ? Number(form.purchase_price) : null,
    purchase_date: form.purchase_date || null,
    notes: form.notes.trim() || null,
    is_favourite: form.is_favourite,
  });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = buildPayload();
      if (mode === "create") {
        const created = await api.createClothing(payload, imageFile as File);
        toast.success(`“${created.name}” added to your wardrobe`);
        navigate(`/wardrobe/${created.id}`);
      } else {
        await api.updateClothing(itemId, payload);
        if (imageFile) {
          try {
            await api.replaceClothingImage(itemId, imageFile);
          } catch (err) {
            toast.warning(
              `Details saved, but the new photo could not be uploaded: ${err instanceof Error ? err.message : "unknown error"}`
            );
            navigate(`/wardrobe/${itemId}`);
            return;
          }
        }
        toast.success("Changes saved");
        navigate(`/wardrobe/${itemId}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save this item");
    } finally {
      setSaving(false);
    }
  };

  const handleCategoriesChanged = async () => {
    await reloadCategories();
  };

  if (mode === "edit" && loadError) {
    return (
      <EmptyState
        icon={ImagePlus}
        title="Piece not found"
        description={loadError}
        action={
          <Button asChild variant="outline">
            <Link to="/wardrobe">
              <ArrowLeft className="h-4 w-4" /> Back to wardrobe
            </Link>
          </Button>
        }
      />
    );
  }

  const hasImage = Boolean(previewUrl || existingItem);
  const imageSrc = previewUrl ?? existingItem?.image_url ?? null;

  return (
    <div>
      <PageHeader
        eyebrow={mode === "edit" ? "Wardrobe" : "New piece"}
        title={mode === "edit" ? "Edit clothing" : "Add clothing"}
        subtitle={
          mode === "edit"
            ? "Refine the details of this piece. Your changes are saved locally."
            : "Photograph a piece from your wardrobe and catalogue it. The more detail you add, the smarter your stylist becomes."
        }
        actions={
          <Button asChild variant="ghost" size="sm" className="h-9">
            <Link to={mode === "edit" ? `/wardrobe/${itemId}` : "/wardrobe"}>
              <ArrowLeft className="h-4 w-4" />
              {mode === "edit" ? "Back to item" : "Back to wardrobe"}
            </Link>
          </Button>
        }
      />

      {loadingItem ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading item…
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="grid gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
            {/* Left column: image + AI */}
            <div className="space-y-5 lg:sticky lg:top-8 lg:self-start">
              <div className="surface overflow-hidden p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">Clothing photograph</p>
                    <p className="text-xs text-muted-foreground">JPG, PNG or WebP · up to {maxUploadMb} MB</p>
                  </div>
                  {hasImage ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <Check className="h-3.5 w-3.5" /> Ready
                    </span>
                  ) : null}
                </div>

                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOver(false);
                    acceptFile(event.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    "relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-[#F3F1ED] transition-colors",
                    dragOver ? "border-foreground/60 bg-secondary" : "border-border",
                    imageError && "border-destructive/60"
                  )}
                >
                  {hasImage ? (
                    <>
                      <ItemImage src={imageSrc} alt="Selected clothing photograph" fit="contain" />
                      {previewUrl ? (
                        <span className="absolute left-3 top-3 rounded-full bg-foreground px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-background">
                          New photo
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center transition-colors hover:bg-secondary/50"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-card text-muted-foreground shadow-sm">
                        <UploadCloud className="h-5 w-5" />
                      </span>
                      <span>
                        <span className="block text-sm font-medium text-foreground">Drop a photo here or click to upload</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          A clean, well-lit shot of a single item works best
                        </span>
                      </span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => acceptFile(event.target.files?.[0])}
                  aria-label="Upload clothing image"
                />

                {imageError ? (
                  <p className="mt-2 text-xs text-destructive" role="alert">
                    {imageError}
                  </p>
                ) : errors.image ? (
                  <p className="mt-2 text-xs text-destructive" role="alert">
                    {errors.image}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                    <ImagePlus className="h-3.5 w-3.5" />
                    {hasImage ? "Choose different photo" : "Choose photo"}
                  </Button>
                  {imageFile ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground"
                      onClick={() => {
                        setImageFile(null);
                        setImageError(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {mode === "edit" && existingItem ? "Keep current photo" : "Remove"}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="rounded-lg border border-amber-200/70 bg-gradient-to-b from-[#FCF8EE] to-card p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">AI-assisted recognition</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      Let Gemini look at the photo and suggest the category, colour, pattern, style and more. You review
                      and edit everything before saving.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      className="mt-3"
                      disabled={!imageFile || analyzing || !aiConfigured}
                      onClick={() => void handleAnalyze()}
                    >
                      {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {analyzing ? "Analysing photo…" : "Analyse with AI"}
                    </Button>
                    {!aiConfigured ? (
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        Add a Gemini API key in <Link to="/settings" className="underline underline-offset-2">Settings</Link> to
                        enable AI analysis. You can still fill in every field manually.
                      </p>
                    ) : !imageFile ? (
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {mode === "edit"
                          ? "Select a new photo above to analyse it. Analysis works on newly chosen images."
                          : "Choose a photo above to enable AI analysis."}
                      </p>
                    ) : null}
                    {aiError ? (
                      <p className="mt-2 text-xs leading-relaxed text-destructive">{aiError}</p>
                    ) : null}
                    {aiSummary ? (
                      <div className="mt-3 rounded-md border border-amber-200/70 bg-card/70 p-2.5">
                        <p className="flex items-center gap-1 text-[11px] font-medium text-amber-900">
                          <Sparkles className="h-3 w-3" /> AI suggestions applied
                        </p>
                        <p className="mt-1 break-words text-xs leading-relaxed text-foreground/80">{aiSummary}</p>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* Right column: form */}
            <div className="space-y-6">
              <section className="surface p-5 sm:p-6">
                <div className="mb-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow text-[10px]">Section 01</p>
                    <h2 className="mt-1 font-display text-2xl">The essentials</h2>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Name / title" htmlFor="name" required error={errors.name} className="sm:col-span-2">
                    <Input
                      id="name"
                      value={form.name}
                      onChange={(event) => setField("name", event.target.value)}
                      placeholder="e.g. Navy Oxford Shirt"
                      maxLength={160}
                      autoComplete="off"
                    />
                  </FormField>

                  <FormField label="Main category" htmlFor="category" required error={errors.category}>
                    <div className="flex gap-2">
                      <SimpleSelect
                        id="category"
                        value={form.category}
                        onValueChange={handleCategoryChange}
                        options={categories.map((c) => c.name)}
                        placeholder={categoriesLoading ? "Loading…" : "Select category"}
                        disabled={categoriesLoading}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="shrink-0"
                        title="Manage categories"
                        aria-label="Manage categories"
                        onClick={() => setManagerOpen(true)}
                      >
                        <Star className="h-4 w-4" />
                      </Button>
                    </div>
                  </FormField>

                  <FormField
                    label="Subcategory"
                    htmlFor="subcategory"
                    optional
                    hint={!form.category ? "Choose a main category first" : undefined}
                  >
                    <SimpleSelect
                      id="subcategory"
                      value={form.subcategory || NONE}
                      onValueChange={(value) => setField("subcategory", value === NONE ? "" : value)}
                      options={[
                        { value: NONE, label: "None" },
                        ...withCurrent(subcategoryNames, form.subcategory).map((name) => ({ value: name, label: name })),
                      ]}
                      disabled={!form.category || subcategoryNames.length === 0}
                    />
                  </FormField>

                  <FormField label="Primary colour" htmlFor="primary_colour" required error={errors.primary_colour}>
                    <div className="flex items-center gap-2">
                      <SimpleSelect
                        id="primary_colour"
                        value={form.primary_colour}
                        onValueChange={(value) => setField("primary_colour", value)}
                        options={withCurrent(COLOURS, form.primary_colour)}
                        placeholder="Select colour"
                      />
                      <FieldBadge active={aiFields.has("primary_colour")} />
                    </div>
                  </FormField>

                  <FormField label="Secondary colour" htmlFor="secondary_colour" optional>
                    <SimpleSelect
                      id="secondary_colour"
                      value={form.secondary_colour || NONE}
                      onValueChange={(value) => setField("secondary_colour", value === NONE ? "" : value)}
                      options={[
                        { value: NONE, label: "None" },
                        ...withCurrent(COLOURS, form.secondary_colour).map((name) => ({ value: name, label: name })),
                      ]}
                    />
                  </FormField>
                </div>
              </section>

              <section className="surface p-5 sm:p-6">
                <div className="mb-5">
                  <p className="eyebrow text-[10px]">Section 02</p>
                  <h2 className="mt-1 font-display text-2xl">Style &amp; details</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Leave anything you're unsure about blank — nothing is assumed.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Pattern" htmlFor="pattern" optional>
                    <div className="flex items-center gap-2">
                      <SimpleSelect
                        id="pattern"
                        value={form.pattern || NONE}
                        onValueChange={(value) => setField("pattern", value === NONE ? "" : value)}
                        options={[{ value: NONE, label: "Not specified" }, ...withCurrent(PATTERNS, form.pattern).map((p) => ({ value: p, label: p }))]}
                      />
                      <FieldBadge active={aiFields.has("pattern")} />
                    </div>
                  </FormField>

                  <FormField label="Style" htmlFor="style" optional>
                    <div className="flex items-center gap-2">
                      <SimpleSelect
                        id="style"
                        value={form.style || NONE}
                        onValueChange={(value) => setField("style", value === NONE ? "" : value)}
                        options={[{ value: NONE, label: "Not specified" }, ...withCurrent(STYLES, form.style).map((s) => ({ value: s, label: s }))]}
                      />
                      <FieldBadge active={aiFields.has("style")} />
                    </div>
                  </FormField>

                  <FormField label="Fabric / material" htmlFor="fabric" optional>
                    <div className="flex items-center gap-2">
                      <Input
                        id="fabric"
                        value={form.fabric}
                        onChange={(event) => setField("fabric", event.target.value)}
                        placeholder="e.g. Cotton, Linen, Denim"
                        maxLength={100}
                      />
                      <FieldBadge active={aiFields.has("fabric")} />
                    </div>
                  </FormField>

                  <FormField label="Fit" htmlFor="fit" optional>
                    <div className="flex items-center gap-2">
                      <SimpleSelect
                        id="fit"
                        value={form.fit || NONE}
                        onValueChange={(value) => setField("fit", value === NONE ? "" : value)}
                        options={[{ value: NONE, label: "Not specified" }, ...withCurrent(FITS, form.fit).map((f) => ({ value: f, label: f }))]}
                      />
                      <FieldBadge active={aiFields.has("fit")} />
                    </div>
                  </FormField>

                  <FormField label="Sleeve type" htmlFor="sleeve_type" optional>
                    <div className="flex items-center gap-2">
                      <SimpleSelect
                        id="sleeve_type"
                        value={form.sleeve_type || NONE}
                        onValueChange={(value) => setField("sleeve_type", value === NONE ? "" : value)}
                        options={[
                          { value: NONE, label: "Not applicable" },
                          ...withCurrent(SLEEVE_TYPES, form.sleeve_type).map((s) => ({ value: s, label: s })),
                        ]}
                      />
                      <FieldBadge active={aiFields.has("sleeve_type")} />
                    </div>
                  </FormField>

                  <FormField label="Season" htmlFor="season" optional>
                    <SimpleSelect
                      id="season"
                      value={form.season || NONE}
                      onValueChange={(value) => setField("season", value === NONE ? "" : value)}
                      options={[{ value: NONE, label: "Not specified" }, ...withCurrent(SEASONS, form.season).map((s) => ({ value: s, label: s }))]}
                    />
                  </FormField>
                </div>
              </section>

              <section className="surface p-5 sm:p-6">
                <div className="mb-5">
                  <p className="eyebrow text-[10px]">Section 03</p>
                  <h2 className="mt-1 font-display text-2xl">Purchase details</h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField label="Brand" htmlFor="brand" optional>
                    <Input
                      id="brand"
                      value={form.brand}
                      onChange={(event) => setField("brand", event.target.value)}
                      placeholder="e.g. Uniqlo"
                      maxLength={100}
                    />
                  </FormField>
                  <FormField label="Purchase price" htmlFor="purchase_price" optional error={errors.purchase_price}>
                    <Input
                      id="purchase_price"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={form.purchase_price}
                      onChange={(event) => setField("purchase_price", event.target.value)}
                      placeholder="0.00"
                    />
                  </FormField>
                  <FormField label="Purchase date" htmlFor="purchase_date" optional>
                    <Input
                      id="purchase_date"
                      type="date"
                      value={form.purchase_date}
                      onChange={(event) => setField("purchase_date", event.target.value)}
                    />
                  </FormField>
                </div>
              </section>

              <section className="surface p-5 sm:p-6">
                <div className="mb-5">
                  <p className="eyebrow text-[10px]">Section 04</p>
                  <h2 className="mt-1 font-display text-2xl">Notes &amp; favourite</h2>
                </div>
                <div className="space-y-5">
                  <FormField label="Personal notes" htmlFor="notes" optional>
                    <Textarea
                      id="notes"
                      value={form.notes}
                      onChange={(event) => setField("notes", event.target.value)}
                      placeholder="Fit notes, care instructions, where you like to wear it…"
                      maxLength={5000}
                      rows={4}
                    />
                  </FormField>
                  <div className="flex items-center justify-between gap-4 rounded-lg border bg-secondary/40 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">Mark as favourite</p>
                      <p className="text-xs text-muted-foreground">Favourites are prioritised by your AI stylist and easy to filter.</p>
                    </div>
                    <Switch
                      checked={form.is_favourite}
                      onCheckedChange={(checked) => setField("is_favourite", checked)}
                      aria-label="Mark as favourite"
                    />
                  </div>
                </div>
              </section>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Button asChild variant="outline" type="button">
                  <Link to={mode === "edit" ? `/wardrobe/${itemId}` : "/wardrobe"}>Cancel</Link>
                </Button>
                <Button type="submit" disabled={saving} className="min-w-[160px]">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Add to wardrobe"}
                </Button>
              </div>
            </div>
          </div>
        </form>
      )}

      <CategoryManagerDialog
        open={managerOpen}
        onOpenChange={setManagerOpen}
        categories={categories}
        onChanged={handleCategoriesChanged}
      />
    </div>
  );
}
