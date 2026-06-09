import Image from "next/image";
import { cn } from "@/lib/utils";
import montraMark from "./montra-mark.png";

/**
 * Montra brand mark — the geometric building/elevator logo on its blue tile.
 * Statically imported so the asset URL respects the `/marketplace` basePath
 * (string srcs aren't basePath-prefixed when images.unoptimized is set).
 */
export function MontraMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex overflow-hidden rounded-lg shadow-sm",
        className
      )}
      aria-hidden="true"
    >
      <Image
        src={montraMark}
        alt=""
        fill
        sizes="48px"
        className="object-cover"
      />
    </span>
  );
}

interface MontraLogoProps {
  /** show the small descriptor line under the wordmark */
  descriptor?: string;
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}

/**
 * Full lockup: mark + "Montra" wordmark (+ optional descriptor line).
 * Used in the header; the footer uses a larger variant.
 */
export function MontraLogo({
  descriptor,
  className,
  markClassName,
  wordmarkClassName,
}: MontraLogoProps) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <MontraMark className={cn("h-10 w-10", markClassName)} />
      <span className="flex flex-col">
        <span
          className={cn(
            "text-lg font-bold leading-none tracking-tight text-foreground",
            wordmarkClassName
          )}
        >
          Montra
        </span>
        {descriptor ? (
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {descriptor}
          </span>
        ) : null}
      </span>
    </span>
  );
}
