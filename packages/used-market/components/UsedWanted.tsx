"use client";

/**
 * USED-MARKET — «مطلوب»: list (ads for me / all / mine), create, and an ad page
 * (the buyer sees replies and contacts/rates repliers; a seller replies with a
 * live listing and/or a note). Same file in frontend-trader.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usedApi, usedError, type GeoCountry } from "@/lib/used/api";
import { notify, usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { Contact, Listing, Page, Wanted } from "@/lib/used/types";
import { BackToUsed, Chip, ContactDialog, UsedEmpty, Pager, Pill, RateDialog, ReportDialog, SellerLine, WantedCard, btn, card, flag, input, useUsedCategories, useUsedCopy, type ReportTarget } from "./kit";

function useSignedIn() {
  const session = useUsedSession();
  useEffect(() => {
    if (!session.loading && !session.signedIn) session.requireSignIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.loading, session.signedIn]);
  return session;
}

/** «مطلوب». `?tab=mine` (buy side: my requests) or `?tab=matching` (sell side: requests that fit my parts); pages wrap it in <Suspense>. */
export function UsedWantedList() {
  const c = useUsedCopy();
  const session = useSignedIn();
  const initial = useSearchParams().get("tab");
  const [tab, setTab] = useState<"matching" | "all" | "mine">(initial === "mine" || initial === "all" ? initial : "matching");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Wanted> | null>(null);
  useEffect(() => {
    if (!session.signedIn) return;
    setData(null);
    (tab === "mine" ? usedApi.wantedMine(page) : usedApi.wantedBrowse({ matching: tab === "matching", page }))
      .then(setData)
      .catch(() => setData({ items: [], total: 0, page, limit: 30 }));
  }, [session.signedIn, tab, page]);
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <BackToUsed side={tab === "mine" ? "buy" : "sell"} />
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{c.L("مطلوب", "Wanted")}</h1>
        <Link href={usedRoutes.wantedNew} className={btn.primary}>{c.L("أضف طلب «مطلوب»", "Post a «wanted» request")}</Link>
      </div>
      <p className="text-sm text-gray-600">{c.L("اكتب ما تبحث عنه، فيصل إلى البائعين المناسبين في دولتك ويردّون عليك.", "Describe what you need; matching sellers in your country get it and reply.")}</p>
      <div className="flex gap-2">
        {(["matching", "all", "mine"] as const).map((x) => (
          <Chip key={x} active={tab === x} onClick={() => { setTab(x); setPage(1); }}>
            {x === "matching" ? c.L("تناسب قطعي", "Fit my parts") : x === "all" ? c.L("كل الطلبات", "All requests") : c.L("طلباتي", "My requests")}
          </Chip>
        ))}
      </div>
      {data && !data.items.length ? (
        tab === "mine" ? (
          <UsedEmpty title={c.L("لم تضف طلب «مطلوب» بعد", "You have not posted a «wanted» request yet")} body={c.L("اكتب القطعة التي تبحث عنها، فتصل إلى البائعين المناسبين في دولتك.", "Describe the part you need; it reaches the right sellers in your country.")} />
        ) : (
          <UsedEmpty title={c.L("لا توجد طلبات «مطلوب» الآن", "No «wanted» requests right now")} body={c.L("سنخبرك عندما يطلب مشترٍ قطعة تناسب إعلاناتك.", "We will tell you when a buyer asks for a part that fits your listings.")} />
        )
      ) : null}
      <div className="space-y-3">{data?.items.map((w) => <WantedCard key={w.id} w={w} />)}</div>
      {data ? <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} /> : null}
    </div>
  );
}

export function UsedWantedForm() {
  const c = useUsedCopy();
  const session = useSignedIn();
  const [countries, setCountries] = useState<GeoCountry[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const cats = useUsedCategories();
  const [brand, setBrand] = useState("");
  const [budget, setBudget] = useState("");
  const [countryCode, setCountryCode] = useState(session.countryCode ?? "EG");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    usedApi.countries().then(setCountries).catch(() => undefined);
  }, []);
  const currency = countries.find((x) => x.code === countryCode)?.currency ?? "";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const w = await usedApi.wantedCreate({
        title: title.trim(),
        description: description.trim() || undefined,
        categoryId: categoryId || undefined,
        brand: brand.trim() || undefined,
        maxBudget: Number(budget) > 0 ? Number(budget) : null,
        countryCode,
      });
      notify.ok(c.L("نُشر إعلانك، وسيصل إلى البائعين المناسبين.", "Posted; matching sellers will get it."));
      window.location.href = usedRoutes.wantedOne(w.id);
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر النشر", "Could not post")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <BackToUsed />
      <h1 className="text-2xl font-bold">{c.L("أضف طلب «مطلوب»", "Post a «wanted» request")}</h1>
      <label className="block space-y-1">
        <span className="text-sm font-medium">{c.L("ماذا تبحث عنه؟", "What are you looking for?")}</span>
        <input className={input} required minLength={3} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.L("مثال: كنترول مستعمل لمصعد 6 أدوار", "E.g. used controller for a 6-stop elevator")} />
      </label>
      <div className="flex flex-wrap gap-2">
        {cats.map((x) => (
          <Chip key={x.id} active={categoryId === x.id} onClick={() => setCategoryId(categoryId === x.id ? "" : x.id)}>{c.cat(x)}</Chip>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <input className={input} maxLength={80} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder={c.L("الماركة (اختياري)", "Brand (optional)")} />
        <select className={input} value={countryCode} onChange={(e) => setCountryCode(e.target.value)} aria-label={c.L("الدولة", "Country")}>
          {countries.map((x) => <option key={x.code} value={x.code}>{c.ar ? x.nameAr : x.nameEn}</option>)}
        </select>
        <input className={input} dir="ltr" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ""))} placeholder={`${c.L("الميزانية القصوى", "Max budget")} ${currency}`} />
      </div>
      <textarea className={input} rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={c.L("تفاصيل (اختياري)", "Details (optional)")} />
      <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>{c.L("أرسل الطلب للبائعين", "Send to sellers")}</button>
    </form>
  );
}

export function UsedWantedDetail({ id }: { id: string }) {
  const c = useUsedCopy();
  const session = useSignedIn();
  const [w, setW] = useState<Wanted | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState("");
  const [note, setNote] = useState("");
  const [contact, setContact] = useState<Contact | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    usedApi.wanted(id).then(setW).catch((e) => setError(usedError(e, c.L("الإعلان غير موجود", "Ad not found"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    if (session.signedIn) load();
  }, [session.signedIn, load]);
  useEffect(() => {
    if (w && !w.isMine) usedApi.mine({ status: "ACTIVE", limit: 50 }).then((r) => setMine(r.items.filter((l) => l.countryCode === w.countryCode))).catch(() => undefined);
  }, [w]);
  if (!w) return <div className="px-4 py-10 text-center text-gray-600">{error ?? "…"}</div>;
  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) notify.ok(done);
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر تنفيذ الطلب", "Something went wrong")));
    } finally {
      setBusy(null);
    }
  };
  const myReply = w.replies?.find((r) => r.isMine);
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <nav className="text-sm text-gray-500">
        <Link href={usedRoutes.wanted} className="hover:underline">{c.L("مطلوب", "Wanted")}</Link> / {w.reference}
      </nav>
      <h1 className="text-2xl font-bold">{w.title}</h1>
      <div className="flex flex-wrap gap-1">
        {w.category ? <Pill>{c.cat(w.category)}</Pill> : null}
        {w.brand ? <Pill>{w.brand}</Pill> : null}
        <Pill>{w.status === "OPEN" ? c.L("مفتوح", "Open") : w.status === "EXPIRED" ? c.L("منتهي", "Expired") : c.L("مغلق", "Closed")}</Pill>
      </div>
      {w.description ? <p className="whitespace-pre-line">{w.description}</p> : null}
      <p className="text-xs text-gray-500">
        {flag(w.countryCode)} {w.maxBudget ? `${c.L("حتى", "Up to")} ${c.money(w.maxBudget, w.currency)} · ` : ""}
        {c.L("ينتهي", "Expires")} {c.date(w.expiresAt)}
      </p>

      {w.isMine ? (
        <>
          {w.status === "OPEN" ? (
            <button type="button" className={btn.outline} disabled={busy === "close"} onClick={() => void run("close", async () => { await usedApi.wantedClose(w.id); load(); }, c.L("أُغلق الإعلان", "Ad closed"))}>
              {c.L("إغلاق الإعلان", "Close the ad")}
            </button>
          ) : null}
          <h2 className="text-lg font-bold">{c.L("الردود", "Replies")} ({w.replies?.length ?? 0})</h2>
          {!w.replies?.length ? <p className="text-sm text-gray-500">{c.L("لا ردود بعد. سنخبرك عند وصول رد.", "No replies yet. We will tell you when one arrives.")}</p> : null}
          <ul className="space-y-3">
            {w.replies?.map((r) => {
              const rateOpen = r.reveal && !r.reveal.reviewed && new Date(r.reveal.rateableAt).getTime() <= Date.now();
              return (
                <li key={r.id} className={`${card} space-y-2`}>
                  <SellerLine seller={r.seller} />
                  {r.listing ? (
                    <Link href={usedRoutes.listing(r.listing.id)} className="block rounded-lg bg-gray-50 p-2 hover:bg-gray-100">
                      <span className="font-semibold">{r.listing.title}</span> · <span dir="ltr" className="tabular-nums">{c.amount(r.listing) ?? "—"}</span>
                    </Link>
                  ) : null}
                  {r.note ? <p className="text-sm">{r.note}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btn.whatsapp} disabled={busy === r.id} onClick={() => void run(r.id, async () => { setContact(await usedApi.wantedContact(r.id)); if (!r.reveal) load(); })}>
                      {r.reveal ? c.L("بيانات التواصل", "Contact details") : c.L("تواصل", "Contact")}
                    </button>
                    {rateOpen ? <button type="button" className={btn.outline} onClick={() => setRateId(r.reveal!.id)}>★ {c.L("قيّم البائع", "Rate")}</button> : null}
                    {r.seller ? <button type="button" className={btn.ghost} onClick={() => setReport({ targetType: "SELLER", sellerUserId: r.seller!.userId })}>{c.L("إبلاغ", "Report")}</button> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          {myReply ? (
            <div className={`${card} text-sm`}>
              <p className="font-semibold">{c.L("ردك", "Your reply")}</p>
              {myReply.listing ? <p>{myReply.listing.title}</p> : null}
              {myReply.note ? <p className="text-gray-600">{myReply.note}</p> : null}
            </div>
          ) : null}
          {w.status === "OPEN" ? (
            <div className={`${card} space-y-2`}>
              <p className="font-semibold">{c.L("رد بأحد إعلاناتك", "Reply with one of your listings")}</p>
              {mine.length ? (
                <select className={input} value={listingId} onChange={(e) => setListingId(e.target.value)} aria-label={c.L("اختر إعلانًا", "Pick a listing")}>
                  <option value="">—</option>
                  {mine.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                </select>
              ) : (
                <p className="text-xs text-gray-500">{c.L("ليس لديك إعلانات نشطة في هذه الدولة. يمكنك إرسال ملاحظة فقط.", "No active listings in this country; you can send a note only.")}</p>
              )}
              <textarea className={input} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={c.L("ملاحظة قصيرة (اختياري)", "Short note (optional)")} />
              <button
                type="button"
                className={btn.primary}
                disabled={busy === "reply" || (!listingId && !note.trim())}
                onClick={() => void run("reply", async () => { await usedApi.wantedReply(w.id, { listingId: listingId || undefined, note: note.trim() || undefined }); load(); }, c.L("أُرسل ردك", "Reply sent"))}
              >
                {c.L("إرسال الرد", "Send reply")}
              </button>
            </div>
          ) : null}
          <button type="button" className={btn.ghost} onClick={() => setReport({ targetType: "WANTED", wantedId: w.id })}>{c.L("إبلاغ عن الإعلان", "Report this ad")}</button>
        </>
      )}
      <ContactDialog contact={contact} onClose={() => setContact(null)} />
      <RateDialog revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); load(); }} />
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
