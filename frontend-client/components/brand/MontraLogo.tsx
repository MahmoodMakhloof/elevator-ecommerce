import { cn } from "@/lib/utils";

/**
 * Montra brand mark — the geometric "M" monogram (chevron wings + elevator
 * shafts) rendered as inline SVG so it stays crisp at any size and needs no
 * basePath-aware asset loading. All diagonals slope 3:4.
 */
const MARK_PATH =
  "M0 0 184 138v179l-32-24V194L0 80Z" +
  "M0 130l80 60v172l-80-60Z" +
  "M110 212l26 19.5V399.5L110 380Z" +
  "M384 0 200 138v179l32-24V194l152-114Z" +
  "M384 130l-80 60v172l80-60Z" +
  "M274 212l-26 19.5V399.5L274 380Z";

export function MontraMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 384 400"
      fill="none"
      aria-hidden="true"
      className={cn("inline-block", className)}
    >
      <defs>
        <linearGradient
          id="montra-mark-grad"
          x1="96"
          y1="0"
          x2="288"
          y2="400"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#0078E8" />
          <stop offset="1" stopColor="#0050B0" />
        </linearGradient>
      </defs>
      <path fill="url(#montra-mark-grad)" d={MARK_PATH} />
    </svg>
  );
}

/** Single-color variant — inherits `currentColor` for theming. */
export function MontraMarkMono({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 384 400"
      fill="none"
      aria-hidden="true"
      className={cn("inline-block", className)}
    >
      <path fill="currentColor" d={MARK_PATH} />
    </svg>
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
 * Full lockup: mark + "MONTRA" wordmark (+ optional descriptor line).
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
      <MontraMark className={cn("h-9 w-9", markClassName)} />

      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-lg font-bold uppercase leading-none tracking-[0.14em] text-foreground",
            wordmarkClassName
          )}
        >
          Montra
        </span>

        {descriptor ? (
          <span className="-mt-1 text-[10px] leading-none font-medium tracking-[0.04em] text-muted-foreground">
            {descriptor}
          </span>
        ) : null}
      </span>
    </span>
  );
}