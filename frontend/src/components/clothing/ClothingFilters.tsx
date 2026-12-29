import { Heart, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect, type SelectOption } from "@/components/ui/simple-select";
import { ITEM_SORT_OPTIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { FilterOptions, WardrobeFilters } from "@/types";

const ALL = "__all__";

interface FilterSelectProps {
  label: string;
  value: string | undefined;
  values: string[];
  onChange: (value: string | undefined) => void;
  disabled?: boolean;
}

function FilterSelect({ label, value, values, onChange, disabled }: FilterSelectProps) {
  const options: SelectOption[] = [
    { value: ALL, label: `All ${label.toLowerCase()}` },
    ...values.map((v) => ({ value: v, label: v })),
  ];
  return (
    <SimpleSelect
      ariaLabel={`Filter by ${label.toLowerCase()}`}
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
      options={options}
      disabled={disabled}
      className={cn(
        "h-9 min-w-[132px] bg-card text-[13px]",
        value && "border-foreground/40 font-medium"
      )}
    />
  );
}

interface ClothingFiltersProps {
  value: WardrobeFilters;
  onChange: (next: WardrobeFilters) => void;
  options: FilterOptions | null;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  resultCount?: number;
}

export function ClothingFilters({
  value,
  onChange,
  options,
  searchInput,
  onSearchInputChange,
  resultCount,
}: ClothingFiltersProps) {
  const subcategoryOptions = value.category
    ? options?.subcategories[value.category] ?? []
    : value.subcategory
      ? [value.subcategory]
      : [];

  const activeCount = [
    value.category,
    value.subcategory,
    value.colour,
    value.style,
    value.season,
    value.brand,
    value.favourites ? "fav" : undefined,
  ].filter(Boolean).length;

  const clearAll = () => {
    onSearchInputChange("");
    onChange({ sort: value.sort ?? "recent" });
  };

  return (
    <div className="surface mb-7 p-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => onSearchInputChange(event.target.value)}
              placeholder="Search your wardrobe by name, brand or notes…"
              className="h-9 pl-9 text-[13px]"
              aria-label="Search wardrobe"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchInputChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              label="Category"
              value={value.category}
              values={options?.categories ?? []}
              onChange={(next) =>
                onChange({ ...value, category: next, subcategory: undefined })
              }
            />
            <FilterSelect
              label="Subcategory"
              value={value.subcategory}
              values={subcategoryOptions}
              disabled={!value.category && !value.subcategory}
              onChange={(next) => onChange({ ...value, subcategory: next })}
            />
            <FilterSelect
              label="Colour"
              value={value.colour}
              values={options?.colours ?? []}
              onChange={(next) => onChange({ ...value, colour: next })}
            />
            <FilterSelect
              label="Style"
              value={value.style}
              values={options?.styles ?? []}
              onChange={(next) => onChange({ ...value, style: next })}
            />
            <FilterSelect
              label="Season"
              value={value.season}
              values={options?.seasons ?? []}
              onChange={(next) => onChange({ ...value, season: next })}
            />
            <FilterSelect
              label="Brand"
              value={value.brand}
              values={options?.brands ?? []}
              onChange={(next) => onChange({ ...value, brand: next })}
            />
            <Button
              type="button"
              variant={value.favourites ? "default" : "outline"}
              size="sm"
              className="h-9 gap-1.5 text-[13px]"
              onClick={() => onChange({ ...value, favourites: value.favourites ? undefined : true })}
              aria-pressed={!!value.favourites}
            >
              <Heart className={cn("h-3.5 w-3.5", value.favourites && "fill-current")} />
              Favourites
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {typeof resultCount === "number" ? (
              <span>
                {resultCount} {resultCount === 1 ? "piece" : "pieces"}
              </span>
            ) : null}
            {activeCount > 0 ? (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
              >
                <X className="h-3 w-3" />
                Clear {activeCount} {activeCount === 1 ? "filter" : "filters"}
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Sort</span>
            <SimpleSelect
              ariaLabel="Sort wardrobe"
              value={value.sort ?? "recent"}
              onValueChange={(next) => onChange({ ...value, sort: next as WardrobeFilters["sort"] })}
              options={ITEM_SORT_OPTIONS}
              className="h-9 min-w-[178px] text-[13px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
