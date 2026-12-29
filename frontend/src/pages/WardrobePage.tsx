import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search, Shirt, SlidersHorizontal, Tags } from "lucide-react";
import { toast } from "sonner";

import { CategoryManagerDialog } from "@/components/clothing/CategoryManagerDialog";
import { ClothingCard } from "@/components/clothing/ClothingCard";
import { ClothingFilters } from "@/components/clothing/ClothingFilters";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories } from "@/hooks/useCategories";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { api } from "@/services/api";
import type { ClothingItem, FilterOptions, WardrobeFilters } from "@/types";

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index}>
          <Skeleton className="aspect-[4/5] w-full rounded-lg bg-[#EFEDE8]" />
          <Skeleton className="mt-3 h-3.5 w-3/4" />
          <Skeleton className="mt-2 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function WardrobePage() {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<WardrobeFilters>(() => ({
    sort: "recent",
    category: searchParams.get("category") ?? undefined,
    favourites: searchParams.get("favourites") === "true" ? true : undefined,
  }));
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 250);

  const [items, setItems] = useState<ClothingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const { categories, reload: reloadCategories } = useCategories();
  const requestId = useRef(0);

  useEffect(() => {
    const nextSearch = debouncedSearch.trim() || undefined;
    setFilters((prev) => (prev.search === nextSearch ? prev : { ...prev, search: nextSearch }));
  }, [debouncedSearch]);

  useEffect(() => {
    let active = true;
    api
      .getFilterOptions()
      .then((data) => {
        if (active) setOptions(data);
      })
      .catch(() => {
        /* filter options are non-critical */
      });
    return () => {
      active = false;
    };
  }, [reloadToken]);

  useEffect(() => {
    const current = ++requestId.current;
    setLoading(true);
    setError(null);
    api
      .getClothing(filters)
      .then((data) => {
        if (current === requestId.current) setItems(data);
      })
      .catch((err) => {
        if (current === requestId.current) {
          setError(err instanceof Error ? err.message : "Could not load your wardrobe");
        }
      })
      .finally(() => {
        if (current === requestId.current) setLoading(false);
      });
  }, [filters, reloadToken]);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        filters.search ||
          filters.category ||
          filters.subcategory ||
          filters.colour ||
          filters.style ||
          filters.season ||
          filters.brand ||
          filters.favourites
      ),
    [filters]
  );

  const handleToggleFavourite = useCallback(async (item: ClothingItem) => {
    try {
      const updated = await api.toggleClothingFavourite(item.id);
      setItems((prev) =>
        filters.favourites
          ? prev.filter((entry) => entry.id !== item.id || updated.is_favourite).map((entry) => (entry.id === item.id ? updated : entry))
          : prev.map((entry) => (entry.id === item.id ? updated : entry))
      );
      setReloadToken((token) => token + 1);
      toast.success(updated.is_favourite ? `“${updated.name}” added to favourites` : `Removed “${updated.name}” from favourites`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update favourite");
    }
  }, [filters.favourites]);

  const clearFilters = () => {
    setSearchInput("");
    setFilters({ sort: filters.sort ?? "recent" });
  };

  const handleCategoriesChanged = async () => {
    await reloadCategories();
    setReloadToken((token) => token + 1);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Collection"
        title="My Wardrobe"
        subtitle="Every piece you own, catalogued and beautifully organised. Filter, search and rediscover your style."
        actions={
          <>
            <Button variant="outline" size="sm" className="h-9" onClick={() => setManagerOpen(true)}>
              <Tags className="h-4 w-4" />
              Categories
            </Button>
            <Button asChild size="sm" className="h-9">
              <Link to="/add">
                <Plus className="h-4 w-4" />
                Add clothing
              </Link>
            </Button>
          </>
        }
      />

      <ClothingFilters
        value={filters}
        onChange={setFilters}
        options={options}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        resultCount={loading ? undefined : items.length}
      />

      {loading ? (
        <GridSkeleton />
      ) : error ? (
        <EmptyState
          icon={SlidersHorizontal}
          title="We couldn't load your wardrobe"
          description={error}
          action={
            <Button variant="outline" onClick={() => setReloadToken((token) => token + 1)}>
              Try again
            </Button>
          }
        />
      ) : items.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={Search}
            title="No pieces match those filters"
            description="Try a different colour, style or search term — or clear the filters to see everything again."
            action={
              <Button variant="outline" onClick={clearFilters}>
                Clear all filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Shirt}
            title="Your wardrobe is waiting"
            description="Photograph your first piece and start building your private digital closet."
            action={
              <Button asChild>
                <Link to="/add">
                  <Plus className="h-4 w-4" />
                  Add your first piece
                </Link>
              </Button>
            }
          />
        )
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {items.map((item, index) => (
            <div
              key={item.id}
              className="animate-fade-in"
              style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
            >
              <ClothingCard item={item} onToggleFavourite={handleToggleFavourite} />
            </div>
          ))}
        </div>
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
