/**
 * v2 badges (docs/DESIGN_SYSTEM.md «شارات», S-Identity): radius 6–8, 12px.
 *   signal      — new / needs your reply (amber, ink text, bold)
 *   pro         — ink fill, amber text (PRO, «سعر PRO»)
 *   verified    — action-soft / action-text («موثّق»)
 *   success     — success-soft («مكتمل»)
 *   danger      — danger-soft («متأخر»)
 *   signal-soft — calm notice (#FFF3DC / #7A4A00)
 *   neutral     — divider grey / muted text
 */
import * as React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "signal" | "pro" | "verified" | "success" | "danger" | "signal-soft" | "neutral";

const TONES: Record<StatusTone, string> = {
  signal: "bg-signal text-signal-foreground font-bold",
  pro: "bg-ink text-signal font-bold",
  verified: "bg-action-soft text-action-text font-semibold",
  success: "bg-success-soft text-success font-semibold",
  danger: "bg-destructive-soft text-destructive font-semibold",
  "signal-soft": "bg-signal-soft text-signal-soft-foreground font-semibold",
  neutral: "bg-divider text-muted-foreground font-semibold",
};

export function StatusBadge({
  tone,
  size = "md",
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLSpanElement> & { tone: StatusTone; size?: "sm" | "md" }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap",
        size === "md" ? "rounded-sm px-2.5 py-1 text-xs leading-5" : "rounded-[6px] px-1.5 text-[10px] leading-4",
        TONES[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
