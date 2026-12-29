import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Bookmark,
  Check,
  Clock,
  CloudRain,
  CloudSun,
  Loader2,
  MapPin,
  Settings2,
  Sparkles,
  Thermometer,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/EmptyState";
import { FormField } from "@/components/common/FormField";
import { PageHeader } from "@/components/common/PageHeader";
import { RecommendedOutfitCard } from "@/components/outfits/RecommendedOutfitCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAiStatus } from "@/hooks/useAiStatus";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  DRESS_PREFERENCES,
  GROUP_TYPES,
  OCCASIONS,
} from "@/lib/constants";
import { cn, formatTemp, recommendedOutfitToPayload } from "@/lib/utils";
import { api } from "@/services/api";
import type {
  RecommendedOutfit,
  RecommendationHistoryEntry,
  RecommendationResponse,
  WeatherResponse,
} from "@/types";

const COUNT_OPTIONS = [3, 4, 5] as const;

function WeatherPreview({
  location,
  mode,
  manualWeather,
  refreshKey,
}: {
  location: string;
  mode: "auto" | "manual";
  manualWeather: string;
  refreshKey: number;
}) {
  const [data, setData] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const debouncedLocation = useDebouncedValue(location.trim(), 700);

  useEffect(() => {
    if (mode !== "auto" || !debouncedLocation) {
      setData(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .getWeather(debouncedLocation)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, debouncedLocation, refreshKey]);

  if (mode === "manual") {
    return (
      <p className="text-xs text-muted-foreground">
        {manualWeather.trim()
          ? "The stylist will dress for the weather you describe."
          : "Optional — without details the stylist assumes mild, comfortable weather."}
      </p>
    );
  }

  if (!location.trim()) {
    return <p className="text-xs text-muted-foreground">Add a location to use live weather, or switch to manual.</p>;
  }
  if (loading) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking the weather in {location.trim()}…
      </p>
    );
  }
  if (!data) return null;
  if (!data.available) {
    return (
      <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-500">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {data.message ?? "Live weather is unavailable — outfits will still be generated."}
      </p>
    );
  }
  const w = data.weather;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border/70 bg-secondary/40 px-3 py-2 text-xs text-foreground/85">
      <span className="inline-flex items-center gap-1.5 font-medium">
        {w.is_rainy ? <CloudRain className="h-4 w-4" /> : <CloudSun className="h-4 w-4" />}
        {w.condition}
      </span>
      <span className="inline-flex items-center gap-1">
        <Thermometer className="h-3.5 w-3.5 text-muted-foreground" />
        {formatTemp(w.temperature_c)}
        {w.feels_like_c !== null && w.feels_like_c !== undefined && Math.abs(w.feels_like_c - (w.temperature_c ?? 0)) >= 1
          ? ` (feels ${formatTemp(w.feels_like_c)})`
          : ""}
      </span>
      {w.humidity !== null && w.humidity !== undefined ? <span>Humidity {Math.round(w.humidity)}%</span> : null}
      {w.wind_kph !== null && w.wind_kph !== undefined ? <span>Wind {Math.round(w.wind_kph)} km/h</span> : null}
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <MapPin className="h-3 w-3" /> {w.location}
      </span>
    </div>
  );
}

export function StylistPage() {
  const { status: aiStatus, loading: aiLoading, configured } = useAiStatus();

  const [occasion, setOccasion] = useState("Casual outing");
  const [customOccasion, setCustomOccasion] = useState("");
  const [groupType, setGroupType] = useState("Friends");
  const [customGroup, setCustomGroup] = useState("");
  const [dressPreference, setDressPreference] = useState("Smart casual");
  const [location, setLocation] = useState("");
  const [weatherMode, setWeatherMode] = useState<"auto" | "manual">("auto");
  const [manualWeather, setManualWeather] = useState("");
  const [instructions, setInstructions] = useState("");
  const [count, setCount] = useState<number>(3);

  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, "saving" | "saved">>({});
  const [weatherRefresh, setWeatherRefresh] = useState(0);

  const [history, setHistory] = useState<RecommendationHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [viewing, setViewing] = useState<RecommendationHistoryEntry | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.getRecommendationHistory(12));
    } catch {
      // history is non-critical
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Prefill from saved settings (best-effort; page works without them)
  useEffect(() => {
    let active = true;
    api
      .getSettings()
      .then((s) => {
        if (!active) return;
        if (s.default_location) setLocation((prev) => prev || s.default_location);
        if (s.default_outfit_style) setDressPreference((prev) => (prev === "Smart casual" ? s.default_outfit_style : prev));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const resolvedOccasion = occasion === "Custom occasion" ? customOccasion.trim() : occasion;
  const resolvedGroup = groupType === "Custom group" ? customGroup.trim() : groupType;
  const canGenerate = useMemo(
    () => !generating && configured && !!resolvedOccasion && !!resolvedGroup,
    [generating, configured, resolvedOccasion, resolvedGroup]
  );

  const handleGenerate = async (regenerate = false) => {
    if (!resolvedOccasion) {
      toast.error("Please describe the occasion.");
      return;
    }
    if (!resolvedGroup) {
      toast.error("Please describe who you are meeting.");
      return;
    }
    setGenerating(true);
    setError(null);
    setSavedKeys({});
    try {
      const excludeNames =
        regenerate && result ? result.outfits.map((outfit) => outfit.name).slice(0, 8) : undefined;
      const response = await api.generateRecommendations({
        occasion,
        custom_occasion: occasion === "Custom occasion" ? customOccasion.trim() : null,
        location: location.trim() || null,
        weather_mode: weatherMode,
        manual_weather: weatherMode === "manual" ? manualWeather.trim() || null : null,
        group_type: groupType,
        custom_group: groupType === "Custom group" ? customGroup.trim() : null,
        dress_preference: dressPreference,
        additional_instructions: instructions.trim() || null,
        count,
        exclude_outfit_names: excludeNames,
      });
      setResult(response);
      setWeatherRefresh((n) => n + 1);
      if (response.rejected_count > 0) {
        toast.info(
          `Skipped ${response.rejected_count} invalid suggestion${response.rejected_count > 1 ? "s" : ""} from the AI.`
        );
      } else {
        toast.success(`${response.outfits.length} outfit${response.outfits.length > 1 ? "s" : ""} styled for you`);
      }
      if (response.message) toast.info(response.message);
      void loadHistory();
      window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not generate outfits";
      setError(message);
      toast.error(message);
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveOutfit = async (outfit: RecommendedOutfit, index: number) => {
    const key = `${result?.history_id ?? "x"}-${index}`;
    if (savedKeys[key] === "saved" || savedKeys[key] === "saving") return;
    setSavedKeys((prev) => ({ ...prev, [key]: "saving" }));
    try {
      const payload = recommendedOutfitToPayload(
        outfit,
        result?.occasion ?? resolvedOccasion,
        [result?.occasion, "AI styled"].filter(Boolean) as string[]
      );
      await api.createOutfit(payload);
      setSavedKeys((prev) => ({ ...prev, [key]: "saved" }));
      toast.success(`“${outfit.name}” saved to your outfits`);
    } catch (err) {
      setSavedKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      toast.error(err instanceof Error ? err.message : "Could not save outfit");
    }
  };

  const viewingOutfits = (viewing?.recommendation_json?.outfits ?? []) as RecommendedOutfit[];
  const viewingWeather = viewing?.weather_context ?? viewing?.recommendation_json?.weather;

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="AI Stylist"
        title="Dress for the moment"
        subtitle="Tell the stylist where you're going, who you'll be with and what the weather is like. Every look is built only from the pieces in your own wardrobe."
      />

      {!aiLoading && !configured ? (
        <div className="mb-8 flex flex-col gap-3 rounded-lg border border-amber-300/70 bg-amber-50 px-4 py-3.5 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The AI stylist needs a Google Gemini API key. Everything else in Vestiaire works without one — add a
              key in Settings whenever you're ready.
            </span>
          </p>
          <Button asChild size="sm" variant="outline" className="shrink-0 bg-card">
            <Link to="/settings">
              <Settings2 className="h-3.5 w-3.5" /> Open settings
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        {/* ------------------------------------------------------------- */}
        {/* Brief form                                                    */}
        {/* ------------------------------------------------------------- */}
        <form
          className="surface h-fit p-5 sm:p-6 xl:sticky xl:top-6"
          onSubmit={(event) => {
            event.preventDefault();
            void handleGenerate();
          }}
        >
          <div className="flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-display text-2xl leading-none">The brief</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            The more you share, the sharper the looks. Fields marked optional can be left blank.
          </p>

          <div className="mt-5 space-y-4">
            <FormField label="Occasion" htmlFor="occasion" required>
              <SimpleSelect id="occasion" value={occasion} onValueChange={setOccasion} options={OCCASIONS} />
              {occasion === "Custom occasion" ? (
                <Input
                  className="mt-2"
                  placeholder="e.g. Rooftop anniversary dinner"
                  value={customOccasion}
                  onChange={(event) => setCustomOccasion(event.target.value)}
                  maxLength={120}
                  aria-label="Describe the custom occasion"
                />
              ) : null}
            </FormField>

            <FormField label="Who are you meeting?" htmlFor="group" required>
              <SimpleSelect id="group" value={groupType} onValueChange={setGroupType} options={GROUP_TYPES} />
              {groupType === "Custom group" ? (
                <Input
                  className="mt-2"
                  placeholder="e.g. Close friends and cousins"
                  value={customGroup}
                  onChange={(event) => setCustomGroup(event.target.value)}
                  maxLength={120}
                  aria-label="Describe the custom group"
                />
              ) : null}
            </FormField>

            <FormField label="Dress preference" htmlFor="dress">
              <SimpleSelect id="dress" value={dressPreference} onValueChange={setDressPreference} options={DRESS_PREFERENCES} />
            </FormField>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-foreground">Weather</span>
                <div className="inline-flex rounded-md border border-input bg-secondary/50 p-0.5 text-[11px] font-medium">
                  {(["auto", "manual"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWeatherMode(mode)}
                      className={cn(
                        "rounded px-2.5 py-1 transition-colors",
                        weatherMode === mode
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      aria-pressed={weatherMode === mode}
                    >
                      {mode === "auto" ? "Live weather" : "Enter manually"}
                    </button>
                  ))}
                </div>
              </div>

              {weatherMode === "auto" ? (
                <FormField label="Location" htmlFor="location" hint="Optional — uses your default location if blank">
                  <Input
                    id="location"
                    placeholder="e.g. Bengaluru"
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    maxLength={120}
                    autoComplete="off"
                  />
                </FormField>
              ) : (
                <FormField label="Describe the weather" htmlFor="manual-weather">
                  <Input
                    id="manual-weather"
                    placeholder="e.g. Hot and humid, 33°C, chance of rain"
                    value={manualWeather}
                    onChange={(event) => setManualWeather(event.target.value)}
                    maxLength={400}
                    autoComplete="off"
                  />
                </FormField>
              )}
              <div className="mt-2">
                <WeatherPreview
                  location={location}
                  mode={weatherMode}
                  manualWeather={manualWeather}
                  refreshKey={weatherRefresh}
                />
              </div>
            </div>

            <FormField
              label="Additional instructions"
              htmlFor="instructions"
              hint="Optional"
            >
              <Textarea
                id="instructions"
                rows={3}
                placeholder="e.g. I'd like to wear my white sneakers. Avoid bright colours."
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                maxLength={1000}
                className="min-h-[84px] resize-y"
              />
            </FormField>

            <div>
              <p className="mb-1.5 text-[13px] font-medium text-foreground">How many looks?</p>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Number of outfits">
                {COUNT_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={count === option}
                    onClick={() => setCount(option)}
                    className={cn(
                      "h-10 rounded-md border text-sm font-medium transition-all",
                      count === option
                        ? "border-foreground bg-foreground text-background shadow-sm"
                        : "border-input bg-card text-foreground hover:bg-accent"
                    )}
                  >
                    {option} looks
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Button type="submit" size="lg" className="mt-6 w-full" disabled={!canGenerate}>
            {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {generating ? "Styling your looks…" : result ? "Style again" : "Style my outfits"}
          </Button>
          {!configured && !aiLoading ? (
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Add a Gemini API key in Settings to enable the stylist.
            </p>
          ) : null}
        </form>

        {/* ------------------------------------------------------------- */}
        {/* Results                                                       */}
        {/* ------------------------------------------------------------- */}
        <div ref={resultsRef} className="min-w-0 space-y-6 scroll-mt-6">
          {generating ? (
            <div className="space-y-5" aria-live="polite" aria-busy="true">
              {Array.from({ length: Math.min(count, 3) }).map((_, index) => (
                <div key={index} className="surface p-6">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {index === 0 ? "Reading your wardrobe and putting looks together…" : "Composing another look…"}
                  </div>
                  <Skeleton className="mt-4 h-8 w-1/2" />
                  <div className="mt-5 grid grid-cols-3 gap-4">
                    <Skeleton className="aspect-[3/4] w-full rounded-lg" />
                    <Skeleton className="aspect-[3/4] w-full rounded-lg" />
                    <Skeleton className="aspect-[3/4] w-full rounded-lg" />
                  </div>
                  <div className="mt-5 space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="surface border-destructive/30 p-6">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                <div>
                  <h3 className="font-display text-xl">The stylist couldn't finish that</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{error}</p>
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => void handleGenerate()}>
                    Try again
                  </Button>
                </div>
              </div>
            </div>
          ) : result ? (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="eyebrow">Styled for {result.occasion}</p>
                  <h2 className="mt-1.5 font-display text-[32px] leading-none tracking-tight">
                    {result.outfits.length} {result.outfits.length === 1 ? "look" : "looks"} from your wardrobe
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {result.weather.location ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {result.weather.location}
                      </span>
                    ) : null}
                    <span className="rounded-full bg-secondary px-2.5 py-0.5">{result.weather.summary}</span>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => void handleGenerate(true)}
                >
                  <Sparkles className="h-3.5 w-3.5" /> Generate fresh looks
                </Button>
              </div>

              {result.outfits.map((outfit, index) => {
                const key = `${result.history_id ?? "x"}-${index}`;
                const state = savedKeys[key];
                return (
                  <RecommendedOutfitCard
                    key={key}
                    outfit={outfit}
                    index={index}
                    actions={
                      <>
                        <Button
                          size="sm"
                          variant={state === "saved" ? "secondary" : "default"}
                          className="h-9"
                          disabled={state === "saving" || state === "saved"}
                          onClick={() => void handleSaveOutfit(outfit, index)}
                        >
                          {state === "saving" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : state === "saved" ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5" />
                          )}
                          {state === "saved" ? "Saved to outfits" : state === "saving" ? "Saving…" : "Save this outfit"}
                        </Button>
                        <Link
                          to="/builder"
                          className="ml-auto text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                          Build your own variation
                        </Link>
                      </>
                    }
                  />
                );
              })}
            </>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="Your personal stylist is ready"
              description="Fill in the brief on the left and Vestiaire will pull together complete looks — top, bottom, shoes, accessories and layering — from the pieces you already own."
              className="min-h-[360px]"
            />
          )}

          {/* ----------------------------------------------------------- */}
          {/* History                                                      */}
          {/* ----------------------------------------------------------- */}
          <section className="surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <h3 className="font-display text-2xl leading-none">Recent sessions</h3>
              </div>
              {history.length > 0 ? (
                <span className="text-xs text-muted-foreground">{history.length} saved</span>
              ) : null}
            </div>

            {historyLoading ? (
              <div className="mt-4 space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : history.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Sessions you generate will be kept here so you can revisit past looks.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border/70">
                {history.map((entry) => {
                  const outfits = (entry.recommendation_json?.outfits ?? []) as RecommendedOutfit[];
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => setViewing(entry)}
                        className="flex w-full items-center gap-3 rounded-md px-1 py-3 text-left transition-colors hover:bg-secondary/50"
                      >
                        <div className="flex -space-x-2">
                          {outfits
                            .slice(0, 3)
                            .flatMap((outfit) => outfit.all_items ?? [])
                            .slice(0, 3)
                            .map((item) => (
                              <img
                                key={item.id}
                                src={item.image_url}
                                alt=""
                                className="h-9 w-9 rounded-full border-2 border-card bg-[#F3F1ED] object-cover"
                                loading="lazy"
                              />
                            ))}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{entry.occasion}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {outfits.length} look{outfits.length === 1 ? "" : "s"}
                            {entry.group_type ? ` · ${entry.group_type}` : ""}
                            {entry.location ? ` · ${entry.location}` : ""}
                          </p>
                        </div>
                        <time className="shrink-0 text-[11px] text-muted-foreground">
                          {new Date(entry.created_at).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                          })}
                        </time>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-5xl p-0">
          {viewing ? (
            <div className="max-h-[88vh] overflow-y-auto p-5 sm:p-6">
              <DialogHeader className="pr-8">
                <p className="eyebrow">Stylist session · {new Date(viewing.created_at).toLocaleString()}</p>
                <DialogTitle>{viewing.occasion}</DialogTitle>
                <DialogDescription>
                  {[viewing.group_type, viewing.user_preferences, viewing.location].filter(Boolean).join(" · ")}
                </DialogDescription>
              </DialogHeader>
              {viewingWeather ? (
                <p className="mt-3 inline-flex rounded-full bg-secondary px-3 py-1 text-xs text-foreground/80">
                  {viewingWeather.summary}
                </p>
              ) : null}
              <div className="mt-5 space-y-5">
                {viewingOutfits.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No outfits recorded in this session.</p>
                ) : (
                  viewingOutfits.map((outfit, index) => (
                    <RecommendedOutfitCard key={index} outfit={outfit} index={index} />
                  ))
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="font-normal">
          {aiStatus?.model ?? "Gemini"}
        </Badge>
        <span>Recommendations are reviewed against your wardrobe — unknown items are never shown.</span>
      </div>
    </div>
  );
}
