"use client";

/**
 * OWNER: agent "PROVIDERS". Reviews of my provider profile (GET /provider/reviews),
 * including the ones hidden by Montra or not counted by the integrity rules.
 */

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type ProviderOwnReview } from "../../technicians/_lib/api";
import { Stars } from "../../technicians/_ui/bits";
import { ProviderGate, useMyProvider } from "../_guard";
import { RowsSkeleton } from "../../technicians/_ui/list";
import { arRatings } from "@/lib/i18n/plural";

export function ProviderReviewsClient() {
  const { L, ago } = useMarket();
  const { me, error } = useMyProvider("/provider/reviews");
  const [items, setItems] = useState<ProviderOwnReview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [listError, setListError] = useState<string | null>(null);
  const hasProfile = !!me?.profile;

  useEffect(() => {
    if (!hasProfile) return;
    servicesApi
      .myReviews(page)
      .then((r) => {
        setItems((prev) => (page === 1 ? r.items : [...(prev ?? []), ...r.items]));
        setTotal(r.total);
      })
      .catch((err) => setListError(apiError(err, L("تعذّر تحميل التقييمات", "Could not load reviews"))));
  }, [hasProfile, page, L]);

  const p = me?.profile;
  return (
    <ProviderGate me={me} error={error}>
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        <div>
          <h1 className="text-2xl font-bold">{L("تقييماتي", "My reviews")}</h1>
          {p && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {p.ratingCount ? (
                <>
                  <Stars value={p.rating} /> {p.rating.toFixed(1)} · {L(arRatings(p.ratingCount), `${p.ratingCount} ${p.ratingCount === 1 ? "review" : "reviews"}`)}
                </>
              ) : (
                L("لا توجد تقييمات محسوبة بعد.", "No counted reviews yet.")
              )}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {L(
              "يقيّمك العميل بعد 24 ساعة من تواصله معك، مرة واحدة لكل طلب. لا تُحتسب تقييمات الحسابات الجديدة جدًا.",
              "Customers rate you 24 hours after contacting you, once per job. Reviews from very new accounts are not counted.",
            )}
          </p>
        </div>
        {listError && <p className="text-sm text-destructive">{listError}</p>}
        {!items && !listError && <RowsSkeleton rows={3} />}
        {items?.length === 0 && <section className="rounded-lg bg-card shadow-1 p-6 text-center text-sm text-muted-foreground">{L("لا توجد تقييمات بعد.", "No reviews yet.")}</section>}
        <ul className="space-y-3">
          {items?.map((r) => (
            <li key={r.id}>
              <section className="rounded-lg bg-card shadow-1 flex flex-col gap-1 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stars value={r.rating} />
                  <span className="text-xs text-muted-foreground">{ago(r.createdAt)}</span>
                </div>
                {r.comment && <p className="whitespace-pre-line text-sm">{r.comment}</p>}
                <div className="flex gap-1">
                  {!r.isPublic && <Badge variant="warning">{L("أخفته الإدارة", "Hidden by Montra")}</Badge>}
                  {r.excludedReason && <Badge variant="secondary">{L("غير محسوب في متوسطك", "Not counted in your average")}</Badge>}
                </div>
              </section>
            </li>
          ))}
        </ul>
        {items && items.length < total && (
          <Button variant="outline" className="w-full" onClick={() => setPage((n) => n + 1)}>
            {L("المزيد", "More")}
          </Button>
        )}
      </div>
    </ProviderGate>
  );
}
