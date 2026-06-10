import { cn } from "@/lib/utils";

/**
 * Montra brand mark — the geometric "M" monogram (chevron wings + elevator
 * shafts) rendered as inline SVG so it stays crisp at any size.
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
