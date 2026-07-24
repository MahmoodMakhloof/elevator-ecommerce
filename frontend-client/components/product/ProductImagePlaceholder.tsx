import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Token-styled stand-in for items without imagery. Fills its (aspect-ratioed)
 * parent so cards and galleries keep a uniform footprint in both themes.
 */
export function ProductImagePlaceholder({
  className,
  iconClassName,
}: {
  className?: string;
  iconClassName?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("grid h-full w-full place-items-center bg-surface", className)}
    >
      <Package
        className={cn("h-10 w-10 text-muted-foreground/40", iconClassName)}
        strokeWidth={1.5}
      />
    </div>
  );
}
