"use client";

/**
 * «تسجيل طلب مكالمة» — an admin logs a customer's phone call as a part request (source PHONE),
 * same path as the apps; the customer gets a WhatsApp tracking link. Below: what admins opened
 * lately (who, source, status, offers).
 */
import { useCallback, useEffect, useState } from "react";
import { PageHeader, Section, LoadingState, ErrorState, DateText, ResponsiveTable } from "@/components/admin";
import { ConciergeForm } from "@/components/market/ConciergeForm";
import { apiClient, type ConciergeRecent } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";

const SOURCE_AR: Record<string, string> = { PHONE: "مكالمة", WHATSAPP: "واتساب" };

export default function ConciergePage() {
  const [rows, setRows] = useState<ConciergeRecent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(() => {
    apiClient.conciergeRecent().then((r) => { setRows(r); setError(null); }).catch((e) => setError(apiErrorText(e)));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <PageHeader title="تسجيل طلب مكالمة" description="العميل اتصل؟ سجّل طلبه هنا. بيتفتح له حساب برقمه ويوصله رابط متابعة على واتساب." />
      <Section title="طلب جديد">
        <ConciergeForm key={formKey} source="PHONE" onDone={load} />
        {formKey >= 0 && rows && (
          <button type="button" className="mt-3 text-xs text-muted-foreground underline" onClick={() => setFormKey((k) => k + 1)}>مكالمة تانية</button>
        )}
      </Section>
      <Section title="آخر ما فتحه الفريق">
        {error ? <ErrorState description={error} onRetry={load} /> : !rows ? <LoadingState variant="list" count={4} /> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">لسه مفيش طلبات.</p>
        ) : (
          <ResponsiveTable
            data={rows}
            getRowKey={(r) => r.id}
            columns={[
              { key: "req", header: "الطلب", mobile: "title", cell: (r) => `${r.reference ?? "—"} · ${r.title}` },
              { key: "cust", header: "العميل", mobile: "subtitle", cell: (r) => <span dir="ltr">{r.customer.phone ?? "—"}{r.customer.shadow ? " · بدون دخول" : ""}</span> },
              { key: "src", header: "المصدر", cell: (r) => `${SOURCE_AR[r.source] ?? r.source}${r.attribution?.utmCampaign ? ` · ${r.attribution.utmCampaign}` : ""}` },
              { key: "status", header: "الحالة", mobile: "badge", cell: (r) => r.status },
              { key: "offers", header: "عروض", cell: (r) => r.offersCount },
              { key: "by", header: "بواسطة", cell: (r) => r.createdBy?.name ?? "—" },
              { key: "at", header: "وقت", cell: (r) => <DateText value={r.createdAt} /> },
            ]}
          />
        )}
      </Section>
    </div>
  );
}
