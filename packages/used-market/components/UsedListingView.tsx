"use client";

/**
 * USED-MARKET — a listing. Buyers: photos, the price hero, ONE primary
 * «تواصل مع البائع» (records the reveal; WhatsApp/call), save, share, report,
 * rate (24 h after contact), details, seller badge and rating. The seller:
 * status, stats, edit, renew, reserved/sold, delete. `initial` is the public
 * (masked) server render. Same file in frontend-trader.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Flag, Heart, MapPin, MessageCircle, Pencil, Share2, Star, Trash2 } from "lucide-react";
import { assetUrl, usedApi, usedError } from "@/lib/used/api";
import { localizeCity, notify, publicListingUrl, usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { Contact, Listing } from "@/lib/used/types";
import {
  BackToUsed,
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
  UsedError,
  UsedFiles,
  UsedPrice,
  UsedThumb,
  btn,
  card,
  useUsedCopy,
  type ReportTarget,
} from "./kit";

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8" role="status" aria-busy="true">
      <div className="h-5 w-32 animate-pulse rounded-xs bg-muted motion-reduce:animate-none" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="aspect-square animate-pulse rounded-lg bg-surface-sunken motion-reduce:animate-none" />
        <div className="space-y-4">
          <div className="h-8 w-3/4 animate-pulse rounded-xs bg-muted motion-reduce:animate-none" />
          <div className="h-10 w-1/2 animate-pulse rounded-xs bg-muted motion-reduce:animate-none" />
          <div className="h-12 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}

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
    setError(null);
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

  if (!l) {
    return error ? (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <BackToUsed />
        <UsedError message={error} onRetry={load} />
      </div>
    ) : (
      <DetailSkeleton />
    );
  }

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
  const place = [localizeCity(l.city, c.ar ? "ar" : "en"), l.region ? (c.ar ? l.region.nameAr : l.region.nameEn) : null, l.country ? (c.ar ? l.country.nameAr : l.country.nameEn) : l.countryCode].filter(Boolean).join(" · ");
  const specs: Array<[string, string | number]> = [
    ...(l.brand ? [[c.L("الماركة", "Brand"), l.brand] as [string, string]] : []),
    ...(l.model ? [[c.L("الموديل", "Model"), l.model] as [string, string]] : []),
    ...(l.year ? [[c.L("سنة الصنع", "Year"), l.year] as [string, number]] : []),
    [c.L("الكمية", "Quantity"), l.quantity],
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 pb-8 pt-2 md:space-y-6 md:py-8">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <BackToUsed side={l.isMine ? "sell" : "buy"} />
        <span aria-hidden>/</span>
        <span dir="ltr" className="tabular-nums">
          {l.reference}
        </span>
      </nav>
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="space-y-3">
          {l.images[img] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetUrl(l.images[img])} alt={l.title} className="aspect-[4/3] w-full rounded-lg bg-photo object-contain shadow-1 md:aspect-square" />
          ) : (
            <UsedThumb src={null} alt={l.title} className="aspect-[4/3] w-full md:aspect-square" />
          )}
          {l.images.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {l.images.map((u, i) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setImg(i)}
                  aria-label={c.L(`الصورة ${i + 1}`, `Photo ${i + 1}`)}
                  aria-current={i === img}
                  className={`size-16 overflow-hidden rounded-sm bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${i === img ? "ring-2 ring-action" : "opacity-80 hover:opacity-100"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetUrl(u)} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold leading-[1.35]">{l.title}</h1>
            <div className="flex flex-wrap gap-1">
              {l.isMine || l.status !== "ACTIVE" ? <StatusPill status={l.status} /> : null}
              {l.category ? <Pill tone={l.safetyCritical ? "warning" : "neutral"}>{c.cat(l.category)}</Pill> : null}
              <ConditionPill condition={l.condition} />
              {l.featured ? <Pill tone="action">{c.L("مميز", "Featured")}</Pill> : null}
            </div>
          </div>

          {/* The hero: the price, then the screen's one primary action. */}
          <div className="space-y-4 rounded-xl bg-card p-4 shadow-2">
            <UsedPrice item={l} big />
            {place ? (
              <p className="flex items-center gap-1 text-[13px] text-muted-foreground">
                <MapPin aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {place}
              </p>
            ) : null}
            {l.isMine ? (
              <div className="space-y-3">
                <OwnerQuickActions item={l} onChanged={setL} />
                {l.status === "PENDING_REVIEW" ? <p className="text-sm text-warning-text">{c.L("إعلانك بانتظار مراجعة الإدارة قبل النشر.", "Waiting for Montra review before it goes live.")}</p> : null}
                {l.status === "REJECTED" && l.rejectionReason ? <p className="text-sm text-destructive">{c.L("سبب الرفض:", "Rejected:")} {l.rejectionReason}</p> : null}
                {l.hiddenAt ? <p className="text-sm text-destructive">{c.L("أُخفي بواسطة الإدارة:", "Hidden by Montra:")} {l.hiddenReason}</p> : null}
                <p className="text-[13px] tabular-nums text-muted-foreground">
                  {c.L("المشاهدات", "Views")} {l.viewsCount ?? 0} · {c.L("التواصل", "Contacts")} {l.revealsCount ?? 0} · {c.L("ينتهي", "Expires")} {c.date(l.expiresAt)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {l.status !== "SOLD" ? (
                    <Link className={btn.small} href={usedRoutes.edit(l.id)}>
                      <Pencil aria-hidden strokeWidth={1.75} />
                      {c.L("تعديل", "Edit")}
                    </Link>
                  ) : null}
                  {l.status === "ACTIVE" ? (
                    <button type="button" className={btn.small} disabled={!!busy} onClick={() => setStatus("RESERVED")}>
                      {c.L("علّمه محجوزًا", "Mark reserved")}
                    </button>
                  ) : null}
                  {l.status === "RESERVED" ? (
                    <button type="button" className={btn.small} disabled={!!busy} onClick={() => setStatus("ACTIVE")}>
                      {c.L("أعد تنشيطه", "Make active")}
                    </button>
                  ) : null}
                  <button type="button" className={`${btn.ghost} text-destructive`} disabled={!!busy} onClick={onRemove}>
                    <Trash2 aria-hidden strokeWidth={1.75} />
                    {c.L("حذف", "Delete")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <button type="button" className={`${btn.primary} w-full`} disabled={busy === "contact"} onClick={onContact}>
                  <MessageCircle aria-hidden strokeWidth={1.75} />
                  {l.reveal ? c.L("بيانات التواصل", "Contact details") : c.L("تواصل مع البائع", "Contact the seller")}
                </button>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn.small} aria-pressed={l.isFavorite} disabled={busy === "fav"} onClick={onFavorite}>
                    <Heart aria-hidden className={l.isFavorite ? "fill-current" : undefined} strokeWidth={1.75} />
                    {l.isFavorite ? c.L("محفوظ", "Saved") : c.L("احفظ", "Save")}
                  </button>
                  <button type="button" className={btn.small} onClick={() => void onShare()}>
                    <Share2 aria-hidden strokeWidth={1.75} />
                    {c.L("شارك", "Share")}
                  </button>
                  <button type="button" className={btn.ghost} onClick={() => session.requireSignIn() && setReport({ targetType: "LISTING", listingId: l.id })}>
                    <Flag aria-hidden strokeWidth={1.75} />
                    {c.L("إبلاغ", "Report")}
                  </button>
                </div>
                {l.reveal ? (
                  l.reveal.reviewed ? (
                    <p className="text-sm text-success">{c.L("قيّمت هذا البائع", "You rated this seller")}</p>
                  ) : rateOpen ? (
                    <button type="button" className={btn.small} onClick={() => setRateId(l.reveal!.id)}>
                      <Star aria-hidden strokeWidth={1.75} />
                      {c.L("قيّم البائع", "Rate the seller")}
                    </button>
                  ) : (
                    <p className="text-[13px] text-muted-foreground">
                      {c.L("يمكنك التقييم بعد", "You can rate after")} {c.date(l.reveal.rateableAt, true)}
                    </p>
                  )
                ) : null}
              </div>
            )}
          </div>
          {l.safetyCritical ? <SafetyNotice documents={l.documentsCount} /> : null}
        </div>
      </div>

      <section className={`${card} space-y-3`} aria-label={c.L("التفاصيل", "Details")}>
        <dl className="divide-y divide-divider text-sm">
          {specs.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-3 first:pt-0">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {l.description ? <p className="whitespace-pre-line pt-1 text-[15px] leading-relaxed">{l.description}</p> : null}
        {l.contactMasked ? <p className="text-[13px] text-muted-foreground">{c.L("أُخفيت أرقام التواصل من النص. استخدم زر «تواصل مع البائع».", "Contact numbers were hidden. Use «Contact the seller».")}</p> : null}
        {l.documents.length ? (
          <div className="space-y-1">
            <p className="text-sm font-medium">{c.L("المستندات", "Documents")}</p>
            <UsedFiles files={l.documents} />
          </div>
        ) : l.documentsCount ? (
          <p className="text-[13px] text-muted-foreground">{c.L(`مرفق ${l.documentsCount} مستند (شهادة فحص…). يظهر بعد التواصل.`, `${l.documentsCount} document(s) attached; visible after contact.`)}</p>
        ) : null}
      </section>

      {!l.isMine && l.seller ? (
        <section className={`${card} space-y-2`} aria-label={c.L("البائع", "Seller")}>
          <p className="text-[13px] text-muted-foreground">{c.L("البائع", "Seller")}</p>
          <SellerLine seller={l.seller} />
          <div className="flex flex-wrap gap-2">
            <Link href={usedRoutes.seller(l.seller.userId)} className={btn.link}>
              {c.L("كل إعلانات البائع", "All listings of this seller")}
            </Link>
            <button type="button" className={btn.ghost} onClick={() => session.requireSignIn() && setReport({ targetType: "SELLER", sellerUserId: l.seller!.userId, listingId: l.id })}>
              {c.L("إبلاغ عن البائع", "Report this seller")}
            </button>
          </div>
        </section>
      ) : null}
      <Disclaimer />

      <ContactDialog contact={contact} onClose={() => setContact(null)} />
      <RateDialog revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); load(); }} />
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
