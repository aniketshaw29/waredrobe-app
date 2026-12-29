import { Link } from "react-router-dom";

import { ItemImage } from "@/components/common/ItemImage";
import { cn } from "@/lib/utils";
import type { ClothingItem } from "@/types";

interface OutfitItemTileProps {
  item: ClothingItem;
  roleLabel?: string;
  variant?: "main" | "small";
  className?: string;
}

export function OutfitItemTile({ item, roleLabel, variant = "main", className }: OutfitItemTileProps) {
  return (
    <Link
      to={`/wardrobe/${item.id}`}
      className={cn("group block min-w-0 focus:outline-none", className)}
      title={`${item.name} — view in wardrobe`}
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-lg border border-border/60 bg-[#F3F1ED]",
          variant === "main" ? "aspect-[3/4]" : "aspect-square"
        )}
      >
        <ItemImage
          src={item.image_url}
          alt={item.name}
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        {roleLabel ? (
          <span className="absolute left-2 top-2 rounded-full bg-card/90 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-foreground/80 shadow-sm backdrop-blur">
            {roleLabel}
          </span>
        ) : null}
      </div>
      <div className="mt-2 min-w-0">
        <p className={cn("truncate font-medium leading-tight text-foreground", variant === "main" ? "text-[13px]" : "text-xs")}>
          {item.name}
        </p>
        {variant === "main" ? (
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {item.primary_colour}
            {item.subcategory ? ` · ${item.subcategory}` : ""}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
