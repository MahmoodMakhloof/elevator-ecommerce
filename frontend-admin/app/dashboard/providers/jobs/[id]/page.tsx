"use client";

/** OWNER: agent "PROVIDERS". One job: details (unmasked), who was notified / saw / declined, offers with hide/show; hide, close. */

import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateText, ErrorState, LoadingState, PageHeader, Section, usePrompt } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { JOB_STATUS_AR, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { fullImageUrl } from "@/lib/content";

export default function ServiceJobAdminPage() {
  const { id } = useParams<{ id: string }>();
  const j = useAsync(() => providersAdmin.job(id) as Promise<any>, [id]);
  const { prompt, dialog } = usePrompt();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      j.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  const reason = (title: string) => prompt({ title, label: "السبب", required: true, requiredMessage: "السبب مطلوب", multiline: true });

  if (j.error) return <ErrorState error={j.error} onRetry={j.reload} />;
  if (!j.data) return <LoadingState variant="detail" />;
  const v = j.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title={`${v.reference} — ${v.title}`}
        description={`${v.category?.nameAr ?? ""} · ${v.region?.nameAr ?? ""} ${v.country?.nameAr ?? ""} · ${v.user?.name ?? ""}`}
        backHref="/dashboard/providers/jobs"
        actions={
          <div className="flex flex-wrap gap-2">
            {v.hiddenAt ? (
              <Button variant="outline" onClick={() => run(() => providersAdmin.unhideJob(v.id), "ظهر الطلب")}>إظهار</Button>
            ) : (
              <Button variant="outline" onClick={async () => { const r = await reason("إخفاء الطلب عن مقدّمي الخدمة"); if (r) await run(() => providersAdmin.hideJob(v.id, r), "أُخفي الطلب"); }}>إخفاء</Button>
            )}
            {v.status === "OPEN" && <Button variant="outline" onClick={() => run(() => providersAdmin.closeJob(v.id), "أُغلق الطلب")}>إغلاق</Button>}
          </div>
        }
      />
      <div className="flex gap-2">
        <Badge variant="outline">{JOB_STATUS_AR[v.status]}</Badge>
        {v.hiddenAt && <Badge variant="warning">مخفي: {v.hiddenReason}</Badge>}
      </div>
      <Section title="التفاصيل">
        {v.description && <p className="whitespace-pre-line text-sm">{v.description}</p>}
        <p className="mt-2 text-sm text-muted-foreground">الموعد: {v.preferredTime ?? "—"} · ينتهي <DateText value={v.expiresAt} withTime /></p>
        {Array.isArray(v.images) && v.images.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {v.images.map((u: string) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="size-20 rounded object-cover" />
            ))}
          </div>
        )}
        {v.voiceNoteUrl && <audio controls src={fullImageUrl(v.voiceNoteUrl) ?? undefined} className="mt-2 w-full" />}
      </Section>
      <Section title={`العروض (${v.offers.length})`}>
        {!v.offers.length ? <p className="text-sm text-muted-foreground">لا توجد عروض.</p> : (
          <ul className="space-y-2 text-sm">
            {v.offers.map((o: any) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-2 rounded border p-2">
                <div>
                  <Link href={`/dashboard/providers/${o.provider.id}`} className="font-semibold hover:underline">{o.provider.displayName}</Link>
                  <p>
                    المعاينة {o.visitFee != null ? money(o.visitFee, o.currency, v.country?.currencyDecimals) : "—"} · التقدير {o.estimateMin != null ? money(o.estimateMin, o.currency, v.country?.currencyDecimals) : "—"}
                    {o.estimateMax != null ? ` – ${money(o.estimateMax, o.currency, v.country?.currencyDecimals)}` : ""} · {o.status} · تواصل {o._count?.reveals ?? 0}
                  </p>
                  {o.availability && <p className="text-muted-foreground">{o.availability}</p>}
                  {o.note && <p className="whitespace-pre-line text-muted-foreground">{o.note}</p>}
                  {o.hiddenAt && <Badge variant="warning">مخفي: {o.hiddenReason}</Badge>}
                </div>
                {o.hiddenAt ? (
                  <Button size="sm" variant="outline" onClick={() => run(() => providersAdmin.unhideOffer(o.id), "ظهر العرض")}>إظهار</Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={async () => { const r = await reason("إخفاء العرض عن العميل"); if (r) await run(() => providersAdmin.hideOffer(o.id, r), "أُخفي العرض"); }}>إخفاء</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={`أُرسل إلى (${v.dispatches.length})`}>
        <ul className="space-y-1 text-sm">
          {v.dispatches.map((d: any) => (
            <li key={d.providerId}>
              <Link href={`/dashboard/providers/${d.providerId}`} className="hover:underline">{d.provider?.displayName}</Link> · <DateText value={d.createdAt} relative />
              {d.seenAt ? " · شاهد" : ""}{d.declinedAt ? " · اعتذر" : ""}
            </li>
          ))}
        </ul>
      </Section>
      {dialog}
    </div>
  );
}
