"use client";

/**
 * USED-MARKET — a listing. Buyers: photos, details, safety notice, seller badge
 * and rating, «تواصل» (records the reveal; WhatsApp/call), save, share, report,
 * rate (24 h after contact). The seller: status, stats, edit, renew,
 * reserved/sold, delete. `initial` is the public (masked) server render.
 * Same file in frontend-trader.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { assetUrl, usedApi, usedError } from "@/lib/used/api";
import { notify, publicListingUrl, usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { Contact, Listing } from "@/lib/used/types";
import {
  ContactDialog,
  Disclaimer,
  OwnerQuickActions,
  Pill,
  RateDialog,
  ReportDialog,
  SafetyNotice,
  SellerLine,
  StatusPill,
  ConditionPill,
  UsedFiles,
  UsedPrice,
  btn,
  card,
  flag,
  useUsedCopy,
  type ReportTarget,
} from "./kit";

export function UsedListingView({ id, initial }: { id: string; initial?: Listing | null }) {
  const c = useUsedCopy();
  const session = useUsedSession();
  const [l, setL] = useState<Listing | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [img, setImg] = useState(0);
  const [contact, setContact] = useState<Contact | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    usedApi
      .listing(id)
      .then(setL)
      .catch((err) => setError(usedError(err, c.L("الإعلان غير موجود", "Listing not found"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Re-read with the session (my favorite/reveal state, the seller's own view).
  useEffect(() => {
    if (session.loading) return;
    if (session.signedIn || !initial) load();
  }, [session.loading, session.signedIn, initial, load]);

  if (!l) return <div className="mx-auto max-w-4xl px-4 py-10 text-center text-gray-600">{error ?? "…"}</div>;

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) notify.ok(done);
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر تنفيذ الطلب. حاول مرة أخرى.", "Something went wrong. Try again.")));
    } finally {
      setBusy(null);
    }
  };
  const onContact = () => {
    if (!session.requireSignIn()) return;
    void run("contact", async () => {
      const r = await usedApi.contact(l.id);
      setContact(r);
      setL({ ...l, title: r.title ?? l.title, description: r.description ?? l.description, documents: r.documents ?? l.documents, contactMasked: false, reveal: l.reveal ?? { id: r.revealId, createdAt: r.revealedAt, rateableAt: r.rateableAt, reviewed: false } });
    });
  };
  const onFavorite = () => {
    if (!session.requireSignIn()) return;
    void run("fav", async () => {
      const r = l.isFavorite ? await usedApi.unfavorite(l.id) : await usedApi.favorite(l.id);
      setL({ ...l, isFavorite: r.favorite });
    });
  };
  const onShare = async () => {
    const url = publicListingUrl(l.id);
    try {
      if (navigator.share) await navigator.share({ title: l.title, url });
      else {
        await navigator.clipboard.writeText(url);
        notify.ok(c.L("نُسخ الرابط", "Link copied"));
      }
    } catch {
      /* cancelled */
    }
  };
  const setStatus = (s: "ACTIVE" | "RESERVED") => void run(s, async () => setL(await usedApi.setStatus(l.id, s)));
  const onRemove = () => {
    if (!window.confirm(c.L("حذف الإعلان نهائيًا؟", "Delete this listing?"))) return;
    void run("remove", async () => {
      await usedApi.remove(l.id);
      window.location.href = usedRoutes.mine;
    });
  };
  const rateOpen = l.reveal && !l.reveal.reviewed && new Date(l.reveal.rateableAt).getTime() <= Date.now();

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <nav className="text-sm text-gray-500">
        <Link href={l.isMine ? `${usedRoutes.home}?side=sell` : usedRoutes.home} className="hover:underline">{c.L("سوق المستعمل", "Used market")}</Link> / {l.reference}
      </nav>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          {l.images[img] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetUrl(l.images[img])} alt={l.title} className="aspect-square w-full rounded-xl bg-gray-100 object-contain" />
          ) : null}
          <div className="flex flex-wrap gap-2">
            {l.images.map((u, i) => (
              <button key={u} type="button" onClick={() => setImg(i)} aria-label={`${i + 1}`} className={`h-16 w-16 overflow-hidden rounded-lg border ${i === img ? "border-[#0B3B60]" : "border-gray-200"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assetUrl(u)} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <h1 className="text-2xl font-bold">{l.title}</h1>
          <UsedPrice item={l} big />
          <div className="flex flex-wrap gap-1">
            <StatusPill status={l.status} />
            {l.category ? <Pill tone={l.safetyCritical ? "bg-amber-100 text-amber-800" : undefined}>{c.cat(l.category)}</Pill> : null}
            <ConditionPill condition={l.condition} />
            {l.featured ? <Pill tone="bg-sky-100 text-sky-800">{c.L("مميز", "Featured")}</Pill> : null}
          </div>
          {l.safetyCritical ? <SafetyNotice /> : null}

          {l.isMine ? (
            <div className={`${card} space-y-2`}>
              <OwnerQuickActions item={l} onChanged={setL} />
              {l.status === "PENDING_REVIEW" ? <p className="text-sm text-amber-700">{c.L("إعلانك بانتظار مراجعة الإدارة قبل النشر.", "Waiting for Montra review before it goes live.")}</p> : null}
              {l.status === "REJECTED" && l.rejectionReason ? <p className="text-sm text-red-700">{c.L("سبب الرفض:", "Rejected:")} {l.rejectionReason}</p> : null}
              {l.hiddenAt ? <p className="text-sm text-red-700">{c.L("أُخفي بواسطة الإدارة:", "Hidden by Montra:")} {l.hiddenReason}</p> : null}
              <p className="text-xs text-gray-500">
                {c.L("المشاهدات", "Views")} {l.viewsCount ?? 0} · {c.L("التواصل", "Contacts")} {l.revealsCount ?? 0} · {c.L("ينتهي", "Expires")} {c.date(l.expiresAt)}
              </p>
              <div className="flex flex-wrap gap-2">
                {l.status !== "SOLD" ? <Link className={btn.outline} href={usedRoutes.edit(l.id)}>{c.L("تعديل", "Edit")}</Link> : null}
                {l.status === "ACTIVE" ? <button type="button" className={btn.outline} disabled={!!busy} onClick={() => setStatus("RESERVED")}>{c.L("محجوز", "Reserved")}</button> : null}
                {l.status === "RESERVED" ? <button type="button" className={btn.outline} disabled={!!busy} onClick={() => setStatus("ACTIVE")}>{c.L("إعادة التنشيط", "Make active")}</button> : null}
                <button type="button" className={btn.danger} disabled={!!busy} onClick={onRemove}>{c.L("حذف", "Delete")}</button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <button type="button" className={`${btn.whatsapp} w-full`} disabled={busy === "contact"} onClick={onContact}>
                {l.reveal ? c.L("بيانات التواصل", "Contact details") : c.L("تواصل", "Contact")}
              </button>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn.outline} aria-pressed={l.isFavorite} disabled={busy === "fav"} onClick={onFavorite}>
                  {l.isFavorite ? "♥ " + c.L("محفوظ", "Saved") : "♡ " + c.L("حفظ", "Save")}
                </button>
                <button type="button" className={btn.outline} onClick={() => void onShare()}>{c.L("مشاركة", "Share")}</button>
                <button type="button" className={btn.ghost} onClick={() => session.requireSignIn() && setReport({ targetType: "LISTING", listingId: l.id })}>{c.L("إبلاغ", "Report")}</button>
              </div>
              {l.reveal ? (
                l.reveal.reviewed ? (
                  <p className="text-sm text-emerald-700">{c.L("قيّمت هذا البائع", "You rated this seller")}</p>
                ) : rateOpen ? (
                  <button type="button" className={btn.outline} onClick={() => setRateId(l.reveal!.id)}>★ {c.L("قيّم البائع", "Rate the seller")}</button>
                ) : (
                  <p className="text-xs text-gray-500">{c.L("يمكنك التقييم بعد", "You can rate after")} {c.date(l.reveal.rateableAt, true)}</p>
                )
              ) : null}
            </div>
          )}

          <dl className="space-y-1 text-sm">
            {l.brand ? <div>{c.L("الماركة:", "Brand:")} {l.brand}</div> : null}
            {l.model ? <div>{c.L("الموديل:", "Model:")} {l.model}</div> : null}
            {l.year ? <div>{c.L("سنة الصنع:", "Year:")} {l.year}</div> : null}
            <div>{c.L("الكمية:", "Quantity:")} {l.quantity}</div>
            <div>
              {flag(l.countryCode)} {[l.city, l.region ? (c.ar ? l.region.nameAr : l.region.nameEn) : null, l.country ? (c.ar ? l.country.nameAr : l.country.nameEn) : l.countryCode].filter(Boolean).join(" · ")}
            </div>
          </dl>
        </div>
      </div>

      {l.description ? <p className="whitespace-pre-line text-gray-800">{l.description}</p> : null}
      {l.contactMasked ? <p className="text-xs text-gray-500">{c.L("أُخفيت أرقام التواصل من النص. استخدم زر «تواصل».", "Contact numbers were hidden. Use «Contact».")}</p> : null}
      {l.documents.length ? (
        <div>
          <p className="font-semibold">{c.L("المستندات", "Documents")}</p>
          <UsedFiles files={l.documents} />
        </div>
      ) : l.documentsCount ? (
        <p className="text-xs text-gray-500">{c.L(`مرفق ${l.documentsCount} مستند (شهادة فحص…). يظهر بعد التواصل.`, `${l.documentsCount} document(s) attached; visible after contact.`)}</p>
      ) : null}

      {!l.isMine && l.seller ? (
        <div className={`${card} space-y-2`}>
          <p className="text-xs text-gray-500">{c.L("البائع", "Seller")}</p>
          <SellerLine seller={l.seller} />
          <div className="flex gap-3">
            <Link href={usedRoutes.seller(l.seller.userId)} className={btn.ghost}>{c.L("كل إعلانات البائع", "All listings of this seller")}</Link>
            <button type="button" className={btn.ghost} onClick={() => session.requireSignIn() && setReport({ targetType: "SELLER", sellerUserId: l.seller!.userId, listingId: l.id })}>
              {c.L("إبلاغ عن البائع", "Report this seller")}
            </button>
          </div>
        </div>
      ) : null}
      <p className="text-xs text-gray-400">{c.L("رقم الإعلان:", "Listing no.")} {l.reference}</p>
      <Disclaimer />

      <ContactDialog contact={contact} onClose={() => setContact(null)} />
      <RateDialog revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); load(); }} />
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
