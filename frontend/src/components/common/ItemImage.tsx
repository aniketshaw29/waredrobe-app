import { useState } from "react";
import { ImageOff } from "lucide-react";

import { assetUrl, cn } from "@/lib/utils";

interface ItemImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  fit?: "cover" | "contain";
}

export function ItemImage({ src, alt, className, imgClassName, fit = "cover" }: ItemImageProps) {
  const [failed, setFailed] = useState(false);
  const url = assetUrl(src);

  if (!url || failed) {
    return (
      <div
        className={cn(
          "flex h-full w-full items-center justify-center bg-[#F3F1ED] text-muted-foreground/60",
          className
        )}
      >
        <ImageOff className="h-6 w-6" aria-hidden="true" />
        <span className="sr-only">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn(fit === "cover" ? "h-full w-full object-cover" : "h-full w-full object-contain", imgClassName, className)}
    />
  );
}
