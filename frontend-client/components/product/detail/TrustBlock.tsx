"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ShieldCheck, Truck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";

/**
 * "ضمان مونترا" (the three commitments published on /warranty) and the
 * delivery facts the platform actually holds. Lists are built by the caller.
 */
export function TrustBlock({
  guarantees,
  delivery,
}: {
  guarantees: { icon: LucideIcon; title: string; sub: string }[];
  delivery: { icon: LucideIcon; text: string }[];
}) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-4">
      {/* ضمان مونترا — links to the full policy on /warranty */}
      <section aria-labelledby="montra-guarantee-title">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 md:px-5">
            <h2
              id="montra-guarantee-title"
              className="flex items-center gap-2 text-small font-semibold text-foreground"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="h-4 w-4" strokeWidth={2} aria-hidden />
              </span>
              {t.guarantee.title}
            </h2>
            <Link
              href="/warranty"
              className="inline-flex min-h-11 shrink-0 items-center text-caption font-medium text-primary hover:underline"
            >
              {t.guarantee.details}
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {guarantees.map((g) => {
              const Icon = g.icon;
              return (
                <li key={g.title} className="flex items-start gap-3.5 px-4 py-3.5 md:px-5">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-small font-medium text-foreground">{g.title}</p>
                    <p className="mt-0.5 text-caption leading-relaxed text-muted-foreground">{g.sub}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-border px-4 py-2.5 text-caption text-muted-foreground md:px-5">
            {t.guarantee.onPlatformOnly}
          </p>
        </Card>
      </section>

      {/* Delivery — coverage and how shipping is priced */}
      <section aria-labelledby="delivery-info-title">
        <Card className="px-4 py-3.5 md:px-5">
          <h2
            id="delivery-info-title"
            className="flex items-center gap-2 text-small font-semibold text-foreground"
          >
            <Truck className="h-5 w-5 text-primary" strokeWidth={1.75} aria-hidden />
            {t.productDelivery.title}
          </h2>
          <ul className="mt-3 space-y-2">
            {delivery.map((d) => {
              const Icon = d.icon;
              return (
                <li
                  key={d.text}
                  className="flex items-start gap-2.5 text-caption leading-relaxed text-muted-foreground"
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>{d.text}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </section>
    </div>
  );
}
