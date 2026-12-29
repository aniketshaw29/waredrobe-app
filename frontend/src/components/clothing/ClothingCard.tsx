import { Link } from "react-router-dom";
import { Heart } from "lucide-react";

import { ItemImage } from "@/components/common/ItemImage";
import { colourHex, isGradientColour } from "@/lib/colours";
import { cn } from "@/lib/utils";
import type { ClothingItem } from "@/types";

interface ClothingCardProps {
  item: ClothingItem;
  onToggleFavourite?: (item: ClothingItem) => void;
  className?: string;
}

export function ClothingCard({ item, onToggleFavourite, className }: ClothingCardProps) {
  const gradient = isGradientColour(item.primary_colour);
  return (
    <Link
      to={`/wardrobe/${item.id}`}
      className={cn("group block focus:outline-none", className)}
      aria-label={`View ${item.name}`}
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg border border-border/60 bg-[#F3F1ED]">
        <ItemImage
          src={item.image_url}
          alt={item.name}
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        {onToggleFavourite ? (
          <button
            type="button"
            aria-label={item.is_favourite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
            aria-pressed={item.is_favourite}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onToggleFavourite(item);
            }}
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-card/85 text-foreground shadow-sm backdrop-blur transition-all hover:scale-105 hover:bg-card"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                item.is_favourite ? "fill-rose-600 text-rose-600" : "text-foreground/70"
              )}
            />
          </button>
        ) : item.is_favourite ? (
          <span className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-card/85 shadow-sm backdrop-blur">
            <Heart className="h-4 w-4 fill-rose-600 text-rose-600" />
          </span>
        ) : null}
      </div>
      <div className="mt-3 space-y-1 px-0.5">
        <h3 className="truncate text-[13.5px] font-medium leading-tight text-foreground group-hover:underline group-hover:underline-offset-4">
          {item.name}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="truncate">
            {item.subcategory ?? item.category}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
            style={{ background: colourHex(item.primary_colour), backgroundSize: gradient ? "cover" : undefined }}
            aria-hidden="true"
          />
          <span className="truncate">{item.primary_colour}</span>
        </div>
      </div>
    </Link>
  );
}
