import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  HardDriveDownload,
  Info,
  KeyRound,
  Loader2,
  MapPin,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/EmptyState";
import { FormField } from "@/components/common/FormField";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Skeleton } from "@/components/ui/skeleton";
import { DRESS_PREFERENCES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { api, exportUrls } from "@/services/api";
import type { AppSettings } from "@/types";

const TEMPERATURE_UNITS = [
  { value: "celsius", label: "Celsius (°C)" },
  { value: "fahrenheit", label: "Fahrenheit (°F)" },
];

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="surface p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground/75">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[26px] leading-none tracking-tight text-foreground">{title}</h2>
              {description ? <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{description}</p> : null}
            </div>
            {action}
          </div>
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </section>
  );
}

interface FormState {
  defaultLocation: string;
  temperatureUnit: string;
  defaultStyle: string;
  model: string;
  maxUploadMb: string;
  imageMaxDimension: string;
}

function formFromSettings(settings: AppSettings): FormState {
  return {
    defaultLocation: settings.default_location ?? "",
    temperatureUnit: settings.temperature_unit || "celsius",
    defaultStyle: settings.default_outfit_style || "Smart casual",
    model: settings.default_gemini_model,
    maxUploadMb: String(settings.max_upload_mb),
    imageMaxDimension: String(settings.image_max_dimension),
  };
}

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<FormState | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getSettings();
      setSettings(data);
      setForm(formFromSettings(data));
      setApiKeyInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const baseline = useMemo(() => (settings ? formFromSettings(settings) : null), [settings]);
  const dirty = useMemo(() => {
    if (!form || !baseline) return false;
    return (
      (Object.keys(baseline) as (keyof FormState)[]).some((key) => form[key] !== baseline[key]) ||
      apiKeyInput.trim().length > 0
    );
  }, [form, baseline, apiKeyInput]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleReset = () => {
    if (settings) setForm(formFromSettings(settings));
    setApiKeyInput("");
    setShowKey(false);
  };

  const handleSave = async () => {
    if (!form || !settings || !baseline) return;

    const maxUpload = Number(form.maxUploadMb);
    if (!Number.isInteger(maxUpload) || maxUpload < 1 || maxUpload > 50) {
      toast.error("Maximum upload size must be a whole number between 1 and 50 MB.");
      return;
    }
    const maxDim = Number(form.imageMaxDimension);
    if (!Number.isInteger(maxDim) || maxDim < 0 || maxDim > 8000) {
      toast.error("Image max dimension must be a whole number between 0 and 8000 (0 keeps the original size).");
      return;
    }

    const payload: Record<string, unknown> = {};
    if (form.defaultLocation.trim() !== baseline.defaultLocation) payload.default_location = form.defaultLocation.trim();
    if (form.temperatureUnit !== baseline.temperatureUnit) payload.temperature_unit = form.temperatureUnit;
    if (form.defaultStyle !== baseline.defaultStyle) payload.default_outfit_style = form.defaultStyle;
    if (form.model !== baseline.model) payload.default_gemini_model = form.model;
    if (String(maxUpload) !== baseline.maxUploadMb) payload.max_upload_mb = maxUpload;
    if (String(maxDim) !== baseline.imageMaxDimension) payload.image_max_dimension = maxDim;
    const newKey = apiKeyInput.trim();
    if (newKey) payload.gemini_api_key = newKey;

    if (Object.keys(payload).length === 0) {
      toast.info("Nothing to save yet.");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateSettings(payload);
      setSettings(updated);
      setForm(formFromSettings(updated));
      setApiKeyInput("");
      setShowKey(false);
      toast.success(newKey ? "Settings and API key saved" : "Settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveKey = async () => {
    setKeyBusy(true);
    try {
      const updated = await api.updateSettings({ clear_gemini_api_key: true });
      setSettings(updated);
      setApiKeyInput("");
      toast.success("Stored Gemini API key removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove the API key");
    } finally {
      setKeyBusy(false);
    }
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-3 h-11 w-52" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[210px] w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-[280px] w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (error || !settings || !form) {
    return (
      <EmptyState
        icon={TriangleAlert}
        title="We couldn't load settings"
        description={error ?? "Something went wrong while reading your preferences."}
        action={
          <Button variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        }
      />
    );
  }

  const keyConfigured = settings.gemini_api_key_configured;
  const keySourceLabel =
    settings.gemini_key_source === "settings"
      ? "Stored in Vestiaire settings"
      : settings.gemini_key_source === "env"
        ? "From GEMINI_API_KEY environment variable"
        : null;

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        subtitle="Tune how Vestiaire looks after your wardrobe — connect the AI stylist, set your defaults and keep a local backup."
        actions={
          <>
            {dirty ? (
              <Button variant="ghost" size="sm" className="h-9" onClick={handleReset} disabled={saving}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            ) : null}
            <Button size="sm" className="h-9" onClick={() => void handleSave()} disabled={!dirty || saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {/* ----------------------------------------------------------- */}
          {/* AI / Gemini                                                  */}
          {/* ----------------------------------------------------------- */}
          <SectionCard
            icon={KeyRound}
            title="AI stylist"
            description="Vestiaire uses Google Gemini to analyse clothing photos and style outfits from your wardrobe. Your key stays on this device."
            action={
              keyConfigured ? (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Configured
                </Badge>
              ) : (
                <Badge variant="warning" className="gap-1">
                  <TriangleAlert className="h-3 w-3" /> Not configured
                </Badge>
              )
            }
          >
            <div className="space-y-4">
              <div>
                {keyConfigured && settings.gemini_api_key_masked ? (
                  <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border/70 bg-secondary/40 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-foreground">Current key</span>
                    <code className="rounded bg-card px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                      {settings.gemini_api_key_masked}
                    </code>
                    {keySourceLabel ? <span className="text-muted-foreground">{keySourceLabel}</span> : null}
                    {settings.gemini_key_source === "settings" ? (
                      <button
                        type="button"
                        onClick={() => void handleRemoveKey()}
                        disabled={keyBusy}
                        className="ml-auto text-xs font-medium text-destructive underline-offset-4 hover:underline disabled:opacity-50"
                      >
                        {keyBusy ? "Removing…" : "Remove key"}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <FormField
                  label={keyConfigured ? "Replace API key" : "Gemini API key"}
                  htmlFor="gemini-key"
                  hint="Get a free key from Google AI Studio. Leave blank to keep the current key."
                >
                  <div className="relative">
                    <Input
                      id="gemini-key"
                      type={showKey ? "text" : "password"}
                      value={apiKeyInput}
                      onChange={(event) => setApiKeyInput(event.target.value)}
                      placeholder={keyConfigured ? "Paste a new key to replace the current one" : "AIza…"}
                      autoComplete="off"
                      spellCheck={false}
                      className="pr-10 font-mono text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((prev) => !prev)}
                      aria-label={showKey ? "Hide API key" : "Show API key"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Gemini model" htmlFor="gemini-model" hint="Flash models are faster; Pro is more thoughtful.">
                  <SimpleSelect
                    id="gemini-model"
                    value={form.model}
                    onValueChange={(value) => update("model", value)}
                    options={settings.gemini_models}
                  />
                </FormField>
                <div className="rounded-md border border-border/70 bg-secondary/30 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
                  <p className="flex items-center gap-1.5 font-medium text-foreground">
                    <Sparkles className="h-3.5 w-3.5" /> Works without a key
                  </p>
                  <p className="mt-1">
                    Cataloguing, filters, outfit building and backups all work offline. Only image analysis, styling
                    advice and AI recommendations need Gemini.
                  </p>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* ----------------------------------------------------------- */}
          {/* Style & weather defaults                                     */}
          {/* ----------------------------------------------------------- */}
          <SectionCard
            icon={MapPin}
            title="Style & weather defaults"
            description="These are prefilled whenever you open the AI Stylist."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Default location" htmlFor="default-location" hint="City used for live weather.">
                <Input
                  id="default-location"
                  value={form.defaultLocation}
                  onChange={(event) => update("defaultLocation", event.target.value)}
                  placeholder="e.g. Bengaluru"
                  maxLength={120}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Temperature unit" htmlFor="temperature-unit">
                <SimpleSelect
                  id="temperature-unit"
                  value={form.temperatureUnit}
                  onValueChange={(value) => update("temperatureUnit", value)}
                  options={TEMPERATURE_UNITS}
                />
              </FormField>
              <FormField label="Default dress preference" htmlFor="default-style">
                <SimpleSelect
                  id="default-style"
                  value={form.defaultStyle}
                  onValueChange={(value) => update("defaultStyle", value)}
                  options={DRESS_PREFERENCES}
                />
              </FormField>
            </div>
          </SectionCard>

          {/* ----------------------------------------------------------- */}
          {/* Uploads                                                      */}
          {/* ----------------------------------------------------------- */}
          <SectionCard
            icon={Upload}
            title="Image uploads"
            description="Control how large photos can be and how much they are compressed when saved locally."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Maximum upload size"
                htmlFor="max-upload"
                hint="In megabytes (1–50). Larger files are rejected with a clear message."
              >
                <div className="relative">
                  <Input
                    id="max-upload"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={form.maxUploadMb}
                    onChange={(event) => update("maxUploadMb", event.target.value)}
                    className="pr-10"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    MB
                  </span>
                </div>
              </FormField>
              <FormField
                label="Image max dimension"
                htmlFor="max-dimension"
                hint="Longest side in pixels (0–8000). Use 0 to keep the original resolution."
              >
                <div className="relative">
                  <Input
                    id="max-dimension"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={8000}
                    value={form.imageMaxDimension}
                    onChange={(event) => update("imageMaxDimension", event.target.value)}
                    className="pr-10"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    px
                  </span>
                </div>
              </FormField>
            </div>
            {Number(form.imageMaxDimension) === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Original resolution will be kept — this can use more disk space for large photos.
              </p>
            ) : null}
          </SectionCard>

          {/* ----------------------------------------------------------- */}
          {/* Backup & export                                              */}
          {/* ----------------------------------------------------------- */}
          <SectionCard
            icon={Database}
            title="Backup & export"
            description="Everything lives on this computer. Download a copy whenever you like — nothing is uploaded anywhere."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <a
                href={exportUrls.backup()}
                className="group flex flex-col rounded-lg border border-border/70 bg-card p-4 transition-all hover:border-foreground/25 hover:shadow-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                download
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground text-background">
                  <HardDriveDownload className="h-4 w-4" />
                </span>
                <span className="mt-3 text-sm font-medium text-foreground">Download database backup</span>
                <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  A complete snapshot of your SQLite database — wardrobe, outfits, categories, history and settings.
                </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <Download className="h-3.5 w-3.5" /> .db file
                </span>
              </a>

              <a
                href={exportUrls.wardrobeJson()}
                className="group flex flex-col rounded-lg border border-border/70 bg-card p-4 transition-all hover:border-foreground/25 hover:shadow-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                download
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-foreground/80">
                  <FileJson className="h-4 w-4" />
                </span>
                <span className="mt-3 text-sm font-medium text-foreground">Export wardrobe as JSON</span>
                <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Clothing items, categories and saved outfits in a human-readable structured file.
                </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <Download className="h-3.5 w-3.5" /> .json file
                </span>
              </a>

              <a
                href={exportUrls.wardrobeCsv()}
                className="group flex flex-col rounded-lg border border-border/70 bg-card p-4 transition-all hover:border-foreground/25 hover:shadow-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                download
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-foreground/80">
                  <FileSpreadsheet className="h-4 w-4" />
                </span>
                <span className="mt-3 text-sm font-medium text-foreground">Export wardrobe as CSV</span>
                <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  A spreadsheet-friendly table of every clothing item and its attributes.
                </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <Download className="h-3.5 w-3.5" /> .csv file
                </span>
              </a>
            </div>
            <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Backups include your saved Gemini API key if you stored one here, so keep them private. Image files are
              not included in database backups.
            </p>
          </SectionCard>

          {/* Save row */}
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {dirty ? (
              <span className="mr-auto text-xs text-muted-foreground">You have unsaved changes.</span>
            ) : null}
            <Button variant="outline" onClick={handleReset} disabled={!dirty || saving}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
            <Button onClick={() => void handleSave()} disabled={!dirty || saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* Side column: app info + quick links                            */}
        {/* ------------------------------------------------------------- */}
        <aside className="space-y-6 lg:sticky lg:top-6">
          <section className="surface p-5">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-muted-foreground" />
              <h2 className="font-display text-2xl leading-none">App info</h2>
            </div>
            <dl className="mt-4 space-y-0">
              <div className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 text-[13px]">
                <dt className="text-muted-foreground">Version</dt>
                <dd className="font-medium text-foreground">Vestiaire {settings.app_version}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 text-[13px]">
                <dt className="text-muted-foreground">Storage</dt>
                <dd className="text-right font-medium text-foreground">SQLite · local</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 text-[13px]">
                <dt className="text-muted-foreground">AI provider</dt>
                <dd className="text-right font-medium text-foreground">Google Gemini</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 text-[13px]">
                <dt className="text-muted-foreground">Weather</dt>
                <dd className="text-right font-medium text-foreground">Open-Meteo</dd>
              </div>
              <div className="py-2.5 text-[13px]">
                <dt className="text-muted-foreground">Database location</dt>
                <dd className="mt-1 break-all rounded bg-secondary/60 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-foreground/85">
                  {settings.data_dir}
                </dd>
              </div>
              <div className="py-2.5 text-[13px]">
                <dt className="text-muted-foreground">Image uploads folder</dt>
                <dd className="mt-1 break-all rounded bg-secondary/60 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-foreground/85">
                  {settings.uploads_dir}
                </dd>
              </div>
            </dl>
          </section>

          <section className="surface p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              <h2 className="font-display text-2xl leading-none">Private by design</h2>
            </div>
            <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-muted-foreground">
              <li className="flex items-start gap-2">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground/60" />
                Your wardrobe photos and data stay on this computer.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground/60" />
                Only the AI features you trigger send requests to Google Gemini — and only the item details needed.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground/60" />
                Weather lookups go to Open-Meteo and contain only your location query.
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm" className="h-8">
                <Link to="/stylist">
                  <Sparkles className="h-3.5 w-3.5" /> Open stylist
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-8">
                <Link to="/wardrobe">Go to wardrobe</Link>
              </Button>
            </div>
          </section>

          {dirty ? (
            <div
              className={cn(
                "rounded-lg border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              )}
            >
              Don't forget to <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void handleSave()}>save your changes</button>{" "}
              before leaving this page.
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
