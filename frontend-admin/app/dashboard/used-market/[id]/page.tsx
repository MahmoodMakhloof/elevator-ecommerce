"use client";

/**
 * USED-MARKET — one listing for the admin: photos, full (unmasked) text,
 * private documents (inspection certificate), seller account, reports; and the
 * actions: approve / reject (safety review), hide / show, mark fraud (+ mute
 * the seller), featured flag (no payment yet), mute / unmute the seller.
 */
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { DateText, ErrorState, LoadingState, PageHeader, useConfirm } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { useAsync } from "@/lib/use-async";
import { DEAL_OUTCOME_AR } from "@/lib/market-complete";
import { USED_CONDITION, USED_SELLER_KIND, USED_STATUS, assetSrc, usedAdminApi, usedPrice, type UsedAdminListing } from "@/lib/used-market";
import { RatingStars } from "@/components/ui/rating-stars";
import { FileText } from "lucide-react";

interface Detail extends UsedAdminListing {
  sellerAccount: { id: string; name: string; loginPhone: string | null; phone: string | null; email: string | null; role: string } | null;
  sellerMute: { mutedAt: string | null; mutedUntil: string | null; muteReason: string | null; mutedNow: boolean } | null;
  reports: Array<{ id: string; targetType: string; reason: string; note: string | null; status: string; createdAt: string }>;
  reveals: number;
  /** Same photo as another listing (exact content hash, COMPLETE-MARKET). */
  duplicateOf?: { id: string; reference: string; title: string; sellerUserId: string; status: string } | null;
  /** «هل اشتريت الإعلان؟» answers of the buyers who revealed it. */
  deals?: Array<{ outcome: string; amount: number | null; currency: string | null; answeredAt: string }>;
}

export default function UsedListingAdminPage() {
  const { id } = useParams<{ id: string }>();
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const data = useAsync(() => usedAdminApi.listing(id) as Promise<Detail>, [id]);
  const l = data.data;

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      data.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  const withReason = async (title: string, destructive = true) => {
    const c = await confirm({ title, confirmLabel: "تأكيد", tone: destructive ? "destructive" : "default", withReason: true, reasonLabel: "السبب (يراه البائع)" });
    if (!c.confirmed) return null;
    const r = c.reason?.trim() ?? "";
    if (r.length < 3) {
      toast.error("اكتب سببًا واضحًا");
      return null;
    }
    return r;
  };
  const openDoc = async (url: string) => {
    try {
      window.open(await usedAdminApi.fileLink(url), "_blank", "noopener");
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  if (data.error) return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!l) return <LoadingState />;

  return (
    <div className="space-y-5">
      {confirmDialog}
      <PageHeader title={`${l.reference} — ${l.title}`} backHref="/dashboard/used-market" backLabel="سوق المستعمل" />
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded bg-muted px-2 py-0.5">{USED_STATUS[l.status] ?? l.status}</span>
        <span className={`rounded px-2 py-0.5 ${l.safetyCritical ? "bg-warning-soft text-warning-text" : "bg-muted"}`}>{l.category?.nameAr ?? "—"}{l.safetyCritical ? " · قسم أمان" : ""}</span>
        {l.safetyFlag ? <span className="rounded bg-warning-soft px-2 py-0.5 text-warning-text">كلمات أمان في النص (للعلم)</span> : null}
        {l.hiddenAt ? <span className="rounded bg-destructive-soft px-2 py-0.5 text-destructive">{l.fraudAt ? "احتيال" : "مخفي"}: {l.hiddenReason}</span> : null}
        {l.duplicateFlag ? (
          <span className="rounded bg-warning-soft px-2 py-0.5 text-warning-text">
            صورة مطابقة لإعلان بائع آخر
            {l.duplicateOf ? (
              <>
                {": "}
                <Link className="underline" href={`/dashboard/used-market/${l.duplicateOf.id}`}>
                  {l.duplicateOf.reference}
                </Link>
              </>
            ) : null}
          </span>
        ) : null}
        {l.deals?.length ? (
          <span className="rounded bg-success-soft px-2 py-0.5 text-success">
            إجابات المشترين: {l.deals.map((d) => `${DEAL_OUTCOME_AR[d.outcome] ?? d.outcome}${d.amount != null ? ` (${d.amount} ${d.currency ?? ""})` : ""}`).join("، ")}
          </span>
        ) : null}
        {l.featured ? <span className="rounded bg-info-soft px-2 py-0.5 text-info">مميز حتى <DateText value={l.featuredUntil ?? ""} /></span> : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {l.status === "PENDING_REVIEW" || l.status === "REJECTED" ? (
          <Button disabled={busy} onClick={() => void act(() => usedAdminApi.approve(l.id), "نُشر الإعلان")}>موافقة ونشر</Button>
        ) : null}
        {l.status !== "REJECTED" && l.status !== "SOLD" ? (
          <Button variant="destructive" disabled={busy} onClick={async () => { const r = await withReason("رفض الإعلان"); if (r) void act(() => usedAdminApi.reject(l.id, r), "رُفض الإعلان"); }}>رفض</Button>
        ) : null}
        {l.hiddenAt ? (
          <Button variant="outline" disabled={busy} onClick={() => void act(() => usedAdminApi.unhide(l.id), "أصبح الإعلان ظاهرًا")}>إظهار</Button>
        ) : (
          <>
            <Button variant="outline" disabled={busy} onClick={async () => { const r = await withReason("إخفاء الإعلان"); if (r) void act(() => usedAdminApi.hide(l.id, r), "أُخفي الإعلان"); }}>إخفاء</Button>
            <Button variant="destructive" disabled={busy} onClick={async () => { const r = await withReason("احتيال: إخفاء الإعلان وإيقاف البائع"); if (r) void act(() => usedAdminApi.fraud(l.id, r, true), "سُجّل كاحتيال"); }}>احتيال</Button>
          </>
        )}
        <Button variant="outline" disabled={busy} onClick={() => void act(() => usedAdminApi.feature(l.id, l.featured ? 0 : 7), l.featured ? "أُزيل التمييز" : "مُيّز 7 أيام")}>
          {l.featured ? "إزالة التمييز" : "تمييز 7 أيام"}
        </Button>
        {l.seller ? (
          l.sellerMute?.mutedNow ? (
            <Button variant="outline" disabled={busy} onClick={() => void act(() => usedAdminApi.unmute(l.seller!.userId), "أُلغي إيقاف البائع")}>إلغاء إيقاف البائع</Button>
          ) : (
            <Button variant="outline" disabled={busy} onClick={async () => { const r = await withReason("إيقاف البائع عن النشر"); if (r) void act(() => usedAdminApi.mute(l.seller!.userId, r), "أُوقف البائع"); }}>إيقاف البائع</Button>
          )
        ) : null}
      </div>
      {l.rejectionReason ? <p className="text-sm text-destructive">سبب الرفض: {l.rejectionReason}</p> : null}

      <div className="flex flex-wrap gap-2">
        {l.images.map((u) => (
          <a key={u} href={assetSrc(u)} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assetSrc(u)} alt="" className="h-32 w-32 rounded object-cover" />
          </a>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1 rounded-lg border p-4 text-sm">
          <p>السعر: {usedPrice(l)}</p>
          <p>الحالة: {l.condition ? USED_CONDITION[l.condition] ?? l.condition : "—"} · الكمية: {l.quantity}</p>
          {l.brand || l.model || l.year ? <p>{[l.brand, l.model, l.year].filter(Boolean).join(" · ")}</p> : null}
          <p>المكان: {[l.city, l.countryCode].filter(Boolean).join(" · ")}</p>
          <p>نُشر <DateText value={l.createdAt} /> · ينتهي <DateText value={l.expiresAt} /></p>
          <p>المشاهدات {l.viewsCount ?? 0} · التواصل {l.reveals}</p>
          {l.description ? <p className="whitespace-pre-line rounded bg-muted p-2">{l.description}</p> : null}
        </div>
        <div className="space-y-2 rounded-lg border p-4 text-sm">
          <p className="font-semibold">المستندات الخاصة {l.safetyCritical ? "(شهادة الفحص اختيارية ومُستحسنة)" : ""}</p>
          {l.documents.length ? (
            l.documents.map((d) => (
              <button key={d.url} type="button" className="flex min-h-11 items-center gap-2 text-start underline" onClick={() => void openDoc(d.url)}>
                <FileText aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {d.name}
              </button>
            ))
          ) : (
            <p className="text-muted-foreground">لا توجد مستندات</p>
          )}
          <p className="pt-2 font-semibold">البائع</p>
          {l.seller ? (
            <p>
              {l.seller.name} · {USED_SELLER_KIND[l.seller.kind] ?? l.seller.kind} {l.seller.verified ? "· موثّق" : ""} · <RatingStars compact value={l.seller.rating} count={l.seller.ratingCount} />
            </p>
          ) : null}
          {l.sellerAccount ? (
            <p className="text-xs text-muted-foreground">
              {l.sellerAccount.name} · <span dir="ltr">{l.sellerAccount.loginPhone ?? l.sellerAccount.phone ?? ""}</span> · {l.sellerAccount.email ?? ""} · {l.sellerAccount.role}
            </p>
          ) : null}
          {l.sellerMute?.mutedNow ? <p className="text-destructive">موقوف: {l.sellerMute.muteReason}</p> : null}
        </div>
      </div>

      {l.reports.length ? (
        <div className="rounded-lg border p-4 text-sm">
          <p className="mb-2 font-semibold">البلاغات على الإعلان والبائع</p>
          <ul className="space-y-1">
            {l.reports.map((r) => (
              <li key={r.id}>
                {r.targetType} · {r.reason} · {r.status} · <DateText value={r.createdAt} relative /> {r.note ? `— ${r.note}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
