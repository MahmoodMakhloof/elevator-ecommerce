"use client";

import Link from "next/link";
import { RotateCcw, ShieldCheck, Handshake, ArrowRight, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface MontraGuaranteeProps {
  variant?: "full" | "compact";
  className?: string;
}

/**
 * Montra Guarantee trust strip — the marketplace buyer-protection block.
 *
 * - `variant="full"`: Card with the 3 guarantee pillars (returns, authenticity,
 *   dispute mediation), the on-platform-only note, and a link to /warranty.
 * - `variant="compact"`: slim single row for product pages (under the buy box).
 *
 * The guarantee applies ONLY to orders placed through the platform.
 */
export function MontraGuarantee({ variant = "full", className }: MontraGuaranteeProps) {
  const { t } = useI18n();

  const items = [
    {
      icon: RotateCcw,
      title: t.guarantee.returnsTitle,
      description: t.guarantee.returnsDescription,
      compactLabel: t.guarantee.compactReturns,
    },
    {
      icon: ShieldCheck,
      title: t.guarantee.authenticityTitle,
      description: t.guarantee.authenticityDescription,
      compactLabel: t.guarantee.compactAuthenticity,
    },
    {
      icon: Handshake,
      title: t.guarantee.mediationTitle,
      description: t.guarantee.mediationDescription,
      compactLabel: t.guarantee.compactMediation,
    },
  ];

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "rounded-xl border border-border bg-surface p-3.5",
          className
        )}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href="/warranty"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold tracking-tight text-foreground transition-colors hover:text-primary"
          >
            <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/10 text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
            {t.guarantee.title}
          </Link>
          <span className="hidden h-4 w-px bg-border-strong sm:block" aria-hidden />
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.compactLabel}
                  className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-success" />
                  {item.compactLabel}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground/80">
          {t.guarantee.onPlatformOnly}
        </p>
      </div>
    );
  }

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="p-4">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <h3 className="text-base font-bold tracking-tight text-foreground">
            {t.guarantee.title}
          </h3>
          <Badge variant="success">{t.guarantee.badge}</Badge>
        </div>

        {/* Pillars */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-lg border border-border bg-surface p-4"
              >
                <span className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="text-sm font-semibold leading-snug text-foreground">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* On-platform-only note */}
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2.5 text-xs text-info">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="leading-relaxed">{t.guarantee.onPlatformOnly}</span>
        </div>

        {/* Footer link */}
        <div className="mt-4 border-t border-border pt-4">
          <Link
            href="/warranty"
            className="group inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
          >
            {t.guarantee.learnMore}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
