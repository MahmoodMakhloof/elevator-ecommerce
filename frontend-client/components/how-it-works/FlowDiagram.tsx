"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FlowStep {
  icon: LucideIcon;
  /** Already-translated short title for the node. */
  title: string;
  /** Already-translated supporting line (optional). */
  sub?: string;
  /** Emphasize this node (e.g. the platform hub or the key automated step). */
  highlight?: boolean;
  /** Tone for the icon/accent — defaults to the brand primary. */
  tone?: "primary" | "success" | "warning";
}

interface FlowDiagramProps {
  steps: FlowStep[];
  /** Pass dir==='rtl' so the connector arrows point the reading direction. */
  isRTL?: boolean;
  className?: string;
}

const toneText: Record<NonNullable<FlowStep["tone"]>, string> = {
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
};

/**
 * A horizontal-on-desktop / vertical-on-mobile sequence of numbered nodes
 * connected by directional arrows. Theme-token driven (works in light + dark)
 * and RTL-aware. Reused for the overview map, each buying path, and the
 * order-status timeline so every diagram on the page reads the same way.
 */
export function FlowDiagram({ steps, isRTL = false, className }: FlowDiagramProps) {
  // On mobile the rail is vertical (arrows point down); on desktop it follows
  // the reading direction (right in LTR, left in RTL).
  const desktopArrow = isRTL ? "md:rotate-180" : "md:rotate-0";

  return (
    <div className={cn("flex flex-col md:flex-row md:items-stretch", className)}>
      {steps.map((step, i) => {
        const Icon = step.icon;
        const isLast = i === steps.length - 1;
        const tone = toneText[step.tone ?? "primary"];
        return (
          <div
            key={i}
            className="flex flex-col md:flex-1 md:flex-row md:items-stretch"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06, duration: 0.4, ease: "easeOut" }}
              className={cn(
                "relative flex flex-1 flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm",
                step.highlight
                  ? "border-primary/40 ring-1 ring-primary/15"
                  : "border-border"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-lg bg-accent">
                  <Icon className={cn("size-5", tone)} />
                </span>
                <span className="text-sm font-bold tabular-nums text-muted-foreground/45">
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>
              <div>
                <h4 className="text-sm font-semibold leading-tight tracking-tight">
                  {step.title}
                </h4>
                {step.sub && (
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {step.sub}
                  </p>
                )}
              </div>
            </motion.div>

            {!isLast && (
              <div
                className="flex shrink-0 items-center justify-center py-1.5 md:py-0 md:px-1"
                aria-hidden
              >
                <ArrowRight
                  className={cn("size-5 text-border-strong rotate-90", desktopArrow)}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
