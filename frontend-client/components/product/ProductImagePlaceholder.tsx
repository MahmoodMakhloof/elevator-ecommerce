import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Token-styled stand-in for items without imagery (or whose file failed).
 * Fills its (aspect-ratioed) parent so cards and galleries keep a uniform
 * footprint in both themes. A soft action-tinted glow behind a brand-blue
 * mark reads as intentional, not as a grey hole where a photo should be.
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
      className={cn(
        "grid h-full w-full place-items-center bg-surface",
        "[background-image:radial-gradient(ellipse_at_50%_45%,hsl(var(--action-soft))_0%,transparent_70%)]",
        className,
      )}
    >
      <Package
        className={cn("h-10 w-10 text-action-text/45", iconClassName)}
        strokeWidth={1.5}
      />
    </div>
  );
}
