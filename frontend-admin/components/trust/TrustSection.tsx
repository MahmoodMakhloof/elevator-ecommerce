"use client";

import { ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { DateText, InfoList, InfoRow, Section } from "@/components/admin";
import { useAsync } from "@/lib/use-async";
import {
  trustAdmin,
  TRUST_BADGE_AR,
  TRUST_REPORT_REASON_AR,
  TRUST_REPORT_STATUS_AR,
  TRUST_SOURCE_AR,
  type TrustRating,
} from "@/lib/trust-profile";

const rate = (r: TrustRating) => (r.count ? `${r.average.toFixed(1)} (${r.count})` : "—");

/** ملف الثقة: ratings per market, verifications, confirmed deals, reports with details (admin only). */
export function TrustSection({ userId }: { userId: string }) {
  const { data: t, error, loading } = useAsync(() => trustAdmin.profile(userId), [userId]);

  if (loading) return null;
  if (error || !t) {
    return (
      <Section title="ملف الثقة" icon={<ShieldCheck />}>
        <p className="text-sm text-muted-foreground">تعذّر تحميل ملف الثقة.</p>
      </Section>
    );
  }
  const m = t.moderation;
  const flags = [
    m.openMarketMuted && "موقوف في السوق المفتوح",
    m.servicesMuted && "موقوف في الخدمات",
    m.servicesHidden && "مخفي من دليل الفنيين",
    m.usedMuted && "موقوف في المستعمل",
  ].filter(Boolean) as string[];

  return (
    <Section title="ملف الثقة" description="مجمّع من كل الأسواق" icon={<ShieldCheck />} className="lg:col-span-2">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          {t.badges.length ? t.badges.map((b) => <Badge key={b} variant="success">{TRUST_BADGE_AR[b] ?? b}</Badge>) : <span className="text-sm text-muted-foreground">لا شارات بعد</span>}
          {flags.map((f) => <Badge key={f} variant="warning">{f}</Badge>)}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <InfoList>
            <InfoRow label="التقييم الإجمالي" value={rate(t.ratings.overall)} />
            <InfoRow label="السوق المفتوح" value={rate(t.ratings.openMarket)} />
            <InfoRow label="الخدمات" value={rate(t.ratings.services)} />
            <InfoRow label="المستعمل" value={rate(t.ratings.used)} />
            <InfoRow label="تقييمات المناقصات (للعلم)" value={t.ratings.tenders.count} />
            <InfoRow label="تقييمات غير محتسبة" value={t.ratings.notCounted} />
            <InfoRow label="تقييم الشركات له كعميل (مناقصات)" value={rate(m.tenderCustomerRating)} />
          </InfoList>
          <InfoList>
            <InfoRow label="الهاتف مؤكَّد" value={t.verifications.phone ? "نعم" : "لا"} />
            <InfoRow label="نشاط تجاري موثّق" value={t.verifications.business ? "نعم" : "لا"} />
            <InfoRow label="توثيق احترافي" value={t.verifications.professional === "COMPANY" ? "شركة" : t.verifications.professional === "TECHNICIAN" ? "فني" : "لا"} />
            {t.verifications.pendingApplication ? <InfoRow label="طلب توثيق" value="قيد المراجعة" /> : null}
            <InfoRow label="صفقات مؤكدة (كبائع/مقدّم)" value={`${t.deals.total} — مفتوح ${t.deals.openMarket} · خدمات ${t.deals.services} · مستعمل ${t.deals.used} · مناقصات ${t.deals.tenders}`} />
            <InfoRow label="مشتريات مؤكدة (كمشترٍ)" value={t.deals.asBuyer} />
            <InfoRow label="حالة العميل / إخفاقات التسليم" value={`${m.customerTrustStatus} / ${m.failedDeliveries}`} />
          </InfoList>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold">
            البلاغات: {t.reports.upheld} مؤكَّد · {t.reports.open} مفتوح · {t.reports.total} الإجمالي
          </h3>
          {t.reports.items.length ? (
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {t.reports.items.map((r) => (
                <li key={r.id} className="flex flex-col gap-1 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{TRUST_SOURCE_AR[r.source] ?? r.source}</Badge>
                    <span className="font-medium">{TRUST_REPORT_REASON_AR[r.reason] ?? r.reason}</span>
                    <span className="text-muted-foreground">{TRUST_REPORT_STATUS_AR[r.status] ?? r.status}{r.action && r.action !== "NONE" ? ` · ${r.action}` : ""}</span>
                    <DateText value={r.createdAt} withTime className="ms-auto text-xs text-muted-foreground" />
                  </div>
                  {r.note ? <p className="text-muted-foreground">{r.note}</p> : null}
                  <p className="text-xs text-muted-foreground" dir="ltr">المُبلِّغ: {r.reporterUserId}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">لا بلاغات.</p>
          )}
        </div>
      </div>
    </Section>
  );
}
