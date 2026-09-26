"use client";

import { Tag, Layers, ShieldCheck, RotateCcw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ValuePillarsProps {
  className?: string;
}

/**
 * Compact 4-pillar value strip — the Montra B2B promise in one line, for
 * installation & maintenance companies. Drop it under a page header on
 * public-funnel pages (catalog, etc.) where there's no other trust cue.
 *
 * Single source of truth for the pillar copy: docs/MARKETING_PILLARS.md
 *   (instant fair pricing · everything in one place · genuine verified parts ·
 *    order with confidence + secure platform payment). The deeper buyer-protection block lives in
 *   <MontraGuarantee>; this is the lightweight, top-of-page version.
 */
export function ValuePillars({ className }: ValuePillarsProps) {
  const { locale } = useI18n();

  const pillars = [
    {
      icon: Tag,
      label: locale === "ar" ? "سعر فوري وعادل" : "Instant, fair price",
    },
    {
      icon: Layers,
      label: locale === "ar" ? "كل حاجة في مكان واحد" : "Everything in one place",
    },
    {
      icon: ShieldCheck,
      label: locale === "ar" ? "قطع أصلية موثّقة" : "Genuine, verified parts",
    },
    {
      icon: RotateCcw,
      label: locale === "ar" ? "ضمان ودفع آمن عبر المنصة" : "Guarantee + secure payment",
    },
  ];

  return (
    <ul
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border bg-surface px-4 py-3.5 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6",
        className
      )}
    >
      {pillars.map((pillar) => {
        const Icon = pillar.icon;
        return (
          <li key={pillar.label} className="flex items-center gap-2 text-sm">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
              <Icon className="h-4 w-4" />
            </span>
            <span className="font-medium text-foreground">{pillar.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
