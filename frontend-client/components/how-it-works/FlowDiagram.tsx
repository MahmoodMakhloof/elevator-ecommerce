"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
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
 * A numbered sequence of steps connected by directional arrows: compact
 * rows on phones (icon · text · number, arrows pointing down) and a
 * horizontal rail from lg up (arrows follow the reading direction).
 * Token-driven (light + dark) and RTL-aware. Reused for the overview map,
 * each ordering path and the order-status timeline so they all read alike.
 */
export function FlowDiagram({ steps, isRTL = false, className }: FlowDiagramProps) {
  // On mobile the rail is vertical (arrows point down); on desktop it follows
  // the reading direction (right in LTR, left in RTL).
  const desktopArrow = isRTL ? "lg:rotate-180" : "lg:rotate-0";

  return (
    <ol className={cn("flex flex-col lg:flex-row lg:items-stretch", className)}>
      {steps.map((step, i) => {
        const Icon = step.icon;
        const isLast = i === steps.length - 1;
        const tone = toneText[step.tone ?? "primary"];
        const number = String(i + 1).padStart(2, "0");
        return (
          <li key={i} className="flex flex-col lg:flex-1 lg:flex-row lg:items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06, duration: 0.4, ease: "easeOut" }}
              className="flex flex-1"
            >
              <Card
                className={cn(
                  "flex flex-1 items-center gap-4 p-4 lg:flex-col lg:items-stretch lg:gap-3 lg:p-5",
                  step.highlight && "border-primary/40 ring-1 ring-primary/15"
                )}
              >
                <div className="flex shrink-0 items-center justify-between lg:w-full">
                  <span className="flex size-11 items-center justify-center rounded bg-accent">
                    <Icon className={cn("size-5", tone)} aria-hidden />
                  </span>
                  <span className="hidden text-small font-semibold tabular-nums text-muted-foreground lg:block" aria-hidden>
                    {number}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-small font-semibold text-foreground lg:text-body">
                    {step.title}
                  </p>
                  {step.sub && (
                    <p className="mt-0.5 text-caption text-muted-foreground lg:mt-1 lg:text-small">
                      {step.sub}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-small font-semibold tabular-nums text-muted-foreground lg:hidden" aria-hidden>
                  {number}
                </span>
              </Card>
            </motion.div>

            {!isLast && (
              <div
                className="flex shrink-0 items-center justify-center py-1 lg:px-1 lg:py-0"
                aria-hidden
              >
                <ArrowRight className={cn("size-4 rotate-90 text-border-strong lg:size-5", desktopArrow)} />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
