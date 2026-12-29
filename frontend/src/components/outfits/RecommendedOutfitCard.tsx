import type { ReactNode } from "react";
import { CalendarCheck, CloudSun, Lightbulb, Palette, Sparkles, Star } from "lucide-react";

import { OutfitItemTile } from "@/components/outfits/OutfitItemTile";
import { ROLE_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { RecommendedOutfit } from "@/types";

interface RecommendedOutfitCardProps {
  outfit: RecommendedOutfit;
  index: number;
  actions?: ReactNode;
  className?: string;
}

function Explanation({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </p>
      <div className="text-[13.5px] leading-relaxed text-foreground/85">{children}</div>
    </div>
  );
}

export function RecommendedOutfitCard({ outfit, index, actions, className }: RecommendedOutfitCardProps) {
  const mainItems = [
    { item: outfit.upper, role: "upper" as const },
    { item: outfit.bottom, role: "bottom" as const },
    { item: outfit.footwear, role: "footwear" as const },
  ].filter((entry) => entry.item !== null);

  const extras = [
    ...outfit.accessories.map((item) => ({ item, role: "accessory" as const })),
    ...outfit.layering.map((item) => ({ item, role: "layering" as const })),
  ];

  return (
    <article className={cn("surface overflow-hidden", className)}>
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow text-[10px]">
              Look {String(index + 1).padStart(2, "0")}
              {index === 0 ? " · Stylist's pick" : ""}
            </p>
            <h3 className="mt-1.5 font-display text-[30px] leading-tight tracking-tight text-foreground">
              {outfit.name}
            </h3>
          </div>
          <div
            className="flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background"
            title="Overall outfit rating out of 10"
          >
            <Star className="h-3.5 w-3.5 fill-current" />
            {outfit.rating.toFixed(1)}
            <span className="font-normal text-background/65">/ 10</span>
          </div>
        </div>

        {mainItems.length > 0 ? (
          <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
            {mainItems.map(({ item, role }) => (
              <OutfitItemTile
                key={`${role}-${item!.id}`}
                item={item!}
                roleLabel={ROLE_LABELS[role]}
                variant="main"
              />
            ))}
          </div>
        ) : null}

        {extras.length > 0 ? (
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-5">
            {extras.map(({ item, role }) => (
              <OutfitItemTile
                key={`${role}-${item.id}`}
                item={item}
                roleLabel={role === "accessory" ? "Accessory" : "Layering"}
                variant="small"
              />
            ))}
          </div>
        ) : null}

        <div className="mt-7 grid gap-x-8 gap-y-5 border-t border-border/70 pt-6 sm:grid-cols-2">
          <Explanation icon={Sparkles} label="Why these items work" className="sm:col-span-2">
            <p>{outfit.why_it_works}</p>
          </Explanation>
          <Explanation icon={Palette} label="Colour coordination">
            <p>{outfit.colour_coordination}</p>
          </Explanation>
          <Explanation icon={CalendarCheck} label="Occasion fit">
            <p>{outfit.occasion_suitability}</p>
          </Explanation>
          <Explanation icon={CloudSun} label="Weather fit">
            <p>{outfit.weather_suitability}</p>
          </Explanation>
          {outfit.styling_tips.length > 0 ? (
            <Explanation icon={Lightbulb} label="Styling tips">
              <ul className="list-disc space-y-1 pl-4 marker:text-muted-foreground">
                {outfit.styling_tips.map((tip, tipIndex) => (
                  <li key={tipIndex}>{tip}</li>
                ))}
              </ul>
            </Explanation>
          ) : null}
        </div>

        {actions ? <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border/70 pt-5">{actions}</div> : null}
      </div>
    </article>
  );
}
