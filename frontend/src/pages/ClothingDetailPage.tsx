import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Heart, Loader2, Pencil, Shirt, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ItemImage } from "@/components/common/ItemImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { colourHex, isGradientColour } from "@/lib/colours";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { api } from "@/services/api";
import type { ClothingItem } from "@/types";

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border/70 py-3 last:border-b-0">
      <dt className="eyebrow text-[10px] tracking-[0.16em]">{label}</dt>
      <dd className="text-sm text-foreground">{children}</dd>
    </div>
  );
}

function ColourValue({ name }: { name: string }) {
  const gradient = isGradientColour(name);
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="inline-block h-3.5 w-3.5 rounded-full border border-black/10"
        style={{ background: colourHex(name), backgroundSize: gradient ? "cover" : undefined }}
      />
      {name}
    </span>
  );
}

export function ClothingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const itemId = Number(id);

  const [item, setItem] = useState<ClothingItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [favBusy, setFavBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isFinite(itemId)) {
      setError("Invalid item.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setItem(await api.getClothingItem(itemId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this item");
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleFavourite = async () => {
    if (!item) return;
    setFavBusy(true);
    try {
      const updated = await api.toggleClothingFavourite(item.id);
      setItem(updated);
      toast.success(updated.is_favourite ? "Added to favourites" : "Removed from favourites");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update favourite");
    } finally {
      setFavBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    setDeleting(true);
    try {
      await api.deleteClothing(item.id);
      toast.success(`“${item.name}” was removed from your wardrobe`);
      navigate("/wardrobe");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete this item");
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="h-4 w-32" />
        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <Skeleton className="aspect-[4/5] w-full rounded-xl bg-[#EFEDE8]" />
          <div className="space-y-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="mt-8 h-40 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <EmptyState
        icon={Shirt}
        title="Piece not found"
        description={error ?? "This clothing item may have been removed."}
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

  return (
    <div className="animate-fade-in">
      <Link
        to="/wardrobe"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to wardrobe
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12">
        <div className="relative overflow-hidden rounded-xl border border-border/60 bg-[#F3F1ED]">
          <div className="flex aspect-[4/5] items-center justify-center">
            <ItemImage src={item.image_url} alt={item.name} fit="contain" />
          </div>
          {item.is_favourite ? (
            <Badge className="absolute left-4 top-4 gap-1 bg-card/90 text-foreground backdrop-blur hover:bg-card">
              <Heart className="h-3 w-3 fill-rose-600 text-rose-600" /> Favourite
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-col">
          <p className="eyebrow">
            {item.category}
            {item.subcategory ? ` · ${item.subcategory}` : ""}
          </p>
          <h1 className="page-title mt-2 text-[42px] leading-[1.02]">{item.name}</h1>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button
              variant={item.is_favourite ? "default" : "outline"}
              size="sm"
              className="h-9"
              onClick={() => void handleToggleFavourite()}
              disabled={favBusy}
              aria-pressed={item.is_favourite}
            >
              {favBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Heart className={cn("h-4 w-4", item.is_favourite && "fill-current")} />
              )}
              {item.is_favourite ? "Favourited" : "Favourite"}
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9">
              <Link to={`/wardrobe/${item.id}/edit`}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 text-muted-foreground hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          </div>

          <div className="mt-7 flex flex-wrap gap-1.5">
            {item.style ? <Badge variant="outline">{item.style}</Badge> : null}
            {item.season ? <Badge variant="outline">{item.season}</Badge> : null}
            {item.brand ? <Badge variant="outline">{item.brand}</Badge> : null}
            {item.pattern ? <Badge variant="outline">{item.pattern}</Badge> : null}
          </div>

          <dl className="mt-7 grid grid-cols-1 gap-x-8 border-t border-border/70 sm:grid-cols-2">
            <DetailRow label="Primary colour">
              <ColourValue name={item.primary_colour} />
            </DetailRow>
            <DetailRow label="Secondary colour">
              {item.secondary_colour ? <ColourValue name={item.secondary_colour} /> : <span className="text-muted-foreground">—</span>}
            </DetailRow>
            <DetailRow label="Pattern">{item.pattern ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Style">{item.style ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Fabric">{item.fabric ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Fit">{item.fit ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Sleeve type">{item.sleeve_type ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Season">{item.season ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Brand">{item.brand ?? <span className="text-muted-foreground">—</span>}</DetailRow>
            <DetailRow label="Purchase price">
              {item.purchase_price !== null && item.purchase_price !== undefined ? (
                formatCurrency(item.purchase_price)
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </DetailRow>
            <DetailRow label="Purchased on">
              {item.purchase_date ? formatDate(item.purchase_date) : <span className="text-muted-foreground">—</span>}
            </DetailRow>
            <DetailRow label="Added to wardrobe">{formatDate(item.created_at)}</DetailRow>
          </dl>

          {item.notes ? (
            <div className="mt-7 rounded-lg border bg-secondary/40 p-4">
              <p className="eyebrow text-[10px]">Personal notes</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{item.notes}</p>
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${item.name}”?`}
        description="This removes the item and its photograph from your local wardrobe. Saved outfits containing it will lose this piece. This cannot be undone."
        confirmLabel="Delete item"
        destructive
        loading={deleting}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
