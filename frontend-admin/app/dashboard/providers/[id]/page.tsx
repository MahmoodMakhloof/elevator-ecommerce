"use client";

/** OWNER: agent "PROVIDERS". One provider: profile, moderation, offers, reviews (hide/show), subscriptions, reports. */

import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateText, ErrorState, InfoList, InfoRow, LoadingState, PageHeader, Section } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { KIND_AR, REPORT_TARGET_AR, SUB_STATUS_AR, TIER_AR, categoryNames, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { RatingStars } from "@/components/ui/rating-stars";
import { ProviderWorksReview } from "../_works";

export default function ProviderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const p = useAsync(() => providersAdmin.provider(id) as Promise<any>, [id]);

  const toggleReview = async (rid: string, isPublic: boolean) => {
    try {
      await providersAdmin.reviewVisibility(rid, isPublic);
      toast.success(isPublic ? "ظهر التقييم" : "أُخفي التقييم");
      p.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  if (p.error) return <ErrorState error={p.error} onRetry={p.reload} />;
  if (!p.data) return <LoadingState variant="detail" />;
  const v = p.data;

  return (
    <div className="space-y-5">
      <PageHeader title={v.displayName} description={`${KIND_AR[v.kind]} · ${v.country?.nameAr ?? v.countryCode ?? ""}`} backHref="/dashboard/providers" />
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">{TIER_AR[v.effectiveTier]}</Badge>
        {v.mutedNow && <Badge variant="warning">موقوف: {v.muteReason}</Badge>}
        {v.hiddenAt && <Badge variant="destructive">مخفي: {v.hiddenReason}</Badge>}
        {!v.user?.proVerifiedAt && <Badge variant="destructive">أُلغي التوثيق</Badge>}
      </div>
      <Section title="البيانات">
        <InfoList>
          <InfoRow label="صاحب الحساب" value={<span>{v.user?.name} · <span dir="ltr">{v.user?.loginPhone ?? v.user?.phone ?? ""}</span></span>} />
          <InfoRow label="الخدمات" value={categoryNames(v.categories)} />
          <InfoRow label="مناطق العمل" value={v.coversWholeCountry ? "كل الدولة" : (v.regions as any[]).map((r) => r.nameAr).join("، ")} />
          <InfoRow label="الماركات" value={(v.brands as string[]).join("، ") || "—"} />
          <InfoRow label="التقييم" value={v.ratingCount ? `${v.rating.toFixed(1)} (${v.ratingCount})` : "—"} />
          <InfoRow label="معدل الرد (90 يومًا)" value={v.responseRate != null ? `${v.responseRate}%` : "—"} />
          <InfoRow label="الاشتراك حتى" value={v.subscribedUntil ? <DateText value={v.subscribedUntil} /> : "—"} />
          <InfoRow label="أُنشئ" value={<DateText value={v.createdAt} />} />
        </InfoList>
        {v.bio && <p className="mt-3 whitespace-pre-line text-sm">{v.bio}</p>}
        {v.otherServices && <p className="mt-2 text-sm">خدمات أخرى: {v.otherServices}</p>}
      </Section>
      {v.user?.id && <ProviderWorksReview userId={v.user.id} />}
      <Section title="آخر العروض">
        {!v.offers.length ? <p className="text-sm text-muted-foreground">لا توجد عروض.</p> : (
          <ul className="space-y-2 text-sm">
            {v.offers.map((o: any) => (
              <li key={o.id} className="flex flex-wrap justify-between gap-2">
                <Link className="hover:underline" href={`/dashboard/providers/jobs/${o.job.id}`}>{o.job.reference} — {o.job.title}</Link>
                <span className="text-muted-foreground">
                  {o.visitFee != null ? money(o.visitFee, o.currency) : ""} {o.hiddenAt ? "· مخفي" : ""} · <DateText value={o.createdAt} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="التقييمات">
        {!v.reviews.length ? <p className="text-sm text-muted-foreground">لا توجد تقييمات.</p> : (
          <ul className="space-y-2 text-sm">
            {v.reviews.map((r: any) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded border p-2">
                <div>
                  <p><RatingStars value={r.rating} /> · {r.user?.name} {r.excludedReason ? `· غير محتسب (${r.excludedReason})` : ""}</p>
                  {r.comment && <p className="text-muted-foreground">{r.comment}</p>}
                </div>
                <Button size="sm" variant="outline" onClick={() => toggleReview(r.id, !r.isPublic)}>{r.isPublic ? "إخفاء" : "إظهار"}</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="الاشتراكات">
        {!v.subscriptions.length ? <p className="text-sm text-muted-foreground">لا توجد مدفوعات.</p> : (
          <ul className="space-y-1 text-sm">
            {v.subscriptions.map((s: any) => (
              <li key={s.id}>{s.referenceCode} · {money(s.amount, s.currency)} · {s.months} شهر · {SUB_STATUS_AR[s.status]} · <DateText value={s.createdAt} /></li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="البلاغات">
        {!v.reports.length ? <p className="text-sm text-muted-foreground">لا توجد بلاغات.</p> : (
          <ul className="space-y-1 text-sm">
            {v.reports.map((r: any) => (
              <li key={r.id}>{REPORT_TARGET_AR[r.targetType]} · {r.reason} · {r.status} · <DateText value={r.createdAt} /> {r.note ? `— ${r.note}` : ""}</li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
