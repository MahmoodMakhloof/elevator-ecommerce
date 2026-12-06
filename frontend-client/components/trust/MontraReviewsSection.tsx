"use client";

import { Quote } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SectionHeader } from "@/components/ui/section-header";
import { hasPublicRating, type ReviewSummary } from "@/lib/trust/types";
import { Stars } from "./Stars";

/** Home page "تقييمات عملاء مونترا" — hidden until there are enough reviews. */
export function MontraReviewsSection({ summary }: { summary?: ReviewSummary | null }) {
  const { locale } = useI18n();
  if (!hasPublicRating(summary)) return null;
  const isAr = locale === "ar";
  const dateFmt = new Intl.DateTimeFormat(isAr ? "ar-EG-u-nu-latn" : "en-GB", { month: "long", year: "numeric" });

  return (
    <section className="border-t border-border" aria-label={isAr ? "تقييمات عملاء مونترا" : "Montra customer reviews"}>
      <div className="container mx-auto px-3 py-8 sm:px-5 md:py-11 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <SectionHeader
            eyebrow={isAr ? "آراء حقيقية" : "Real feedback"}
            title={isAr ? "تقييمات عملاء مونترا" : "Montra customer reviews"}
            description={
              isAr
                ? "تقييمات من عملاء استلموا طلباتهم فعلاً."
                : "Ratings from customers who actually received their orders."
            }
          />
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <span className="text-3xl font-bold tabular-nums text-foreground">{summary.average.toFixed(1)}</span>
            <div className="flex flex-col gap-1">
              <Stars value={summary.average} />
              <span className="text-xs text-muted-foreground">
                {isAr ? `من ${summary.count} تقييم` : `from ${summary.count} reviews`}
              </span>
            </div>
          </div>
        </div>

        {summary.recent.length > 0 && (
          <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {summary.recent.map((r, i) => (
              <li
                key={`${r.date}-${i}`}
                className="flex h-full flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <Stars value={r.rating} />
                  <Quote className="size-5 text-electric/40" aria-hidden />
                </div>
                <p className="flex-1 text-sm leading-7 text-foreground">{r.comment}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{r.name}</span>
                  {r.governorate ? ` · ${r.governorate}` : ""} · {dateFmt.format(new Date(r.date))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
