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
import { Flag, MessageCircle, Plus, Star } from "lucide-react";
import { BackToUsed, Chip, ContactDialog, ListingSkeleton, UsedEmpty, UsedError, UsedHeader, Pager, Pill, RateDialog, ReportDialog, SellerLine, WantedCard, btn, card, input, textarea, useUsedCategories, useUsedCopy, type ReportTarget } from "./kit";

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
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!session.signedIn) return;
    setData(null);
    setError(null);
    (tab === "mine" ? usedApi.wantedMine(page) : usedApi.wantedBrowse({ matching: tab === "matching", page }))
      .then(setData)
      .catch((e) => setError(usedError(e, c.L("تعذّر التحميل", "Could not load"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.signedIn, tab, page, attempt]);
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <BackToUsed side={tab === "mine" ? "buy" : "sell"} />
      <UsedHeader
        title={c.L("مطلوب", "Wanted")}
        subtitle={c.L("اكتب ما تبحث عنه، فيصل إلى البائعين المناسبين في دولتك ويردّون عليك.", "Describe what you need; matching sellers in your country get it and reply.")}
        action={
          <Link href={usedRoutes.wantedNew} className={btn.primary}>
            <Plus aria-hidden strokeWidth={1.75} />
            {c.L("أضف طلب «مطلوب»", "Post a «wanted» request")}
          </Link>
        }
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
        {(["matching", "all", "mine"] as const).map((x) => (
          <Chip key={x} active={tab === x} onClick={() => { setTab(x); setPage(1); }}>
            {x === "matching" ? c.L("تناسب قطعي", "Fit my parts") : x === "all" ? c.L("كل الطلبات", "All requests") : c.L("طلباتي", "My requests")}
          </Chip>
        ))}
      </div>
      {error ? <UsedError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {session.signedIn && !data && !error ? <ListingSkeleton count={2} /> : null}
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
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <BackToUsed />
      <UsedHeader title={c.L("أضف طلب «مطلوب»", "Post a «wanted» request")} />
      <label className="block space-y-2">
        <span className="text-sm font-medium">{c.L("ماذا تبحث عنه؟", "What are you looking for?")}</span>
        <input className={input} required minLength={3} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.L("مثال: كنترول مستعمل لمصعد 6 أدوار", "E.g. used controller for a 6-stop elevator")} />
      </label>
      <div className="flex flex-wrap gap-2">
        {cats.map((x) => (
          <Chip key={x.id} active={categoryId === x.id} onClick={() => setCategoryId(categoryId === x.id ? "" : x.id)}>{c.cat(x)}</Chip>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <input className={input} maxLength={80} value={brand} onChange={(e) => setBrand(e.target.value)} aria-label={c.L("الماركة (اختياري)", "Brand (optional)")} placeholder={c.L("الماركة (اختياري)", "Brand (optional)")} />
        <select className={input} value={countryCode} onChange={(e) => setCountryCode(e.target.value)} aria-label={c.L("الدولة", "Country")}>
          {countries.map((x) => <option key={x.code} value={x.code}>{c.ar ? x.nameAr : x.nameEn}</option>)}
        </select>
        <input className={input} dir="ltr" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ""))} aria-label={c.L("الميزانية القصوى", "Max budget")} placeholder={`${c.L("الميزانية القصوى", "Max budget")} ${currency}`} />
      </div>
      <textarea className={textarea} aria-label={c.L("تفاصيل (اختياري)", "Details (optional)")} rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={c.L("تفاصيل (اختياري)", "Details (optional)")} />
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
  if (!w) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <BackToUsed />
        {error ? <UsedError message={error} onRetry={load} /> : <ListingSkeleton count={1} />}
      </div>
    );
  }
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
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <BackToUsed side={w.isMine ? "buy" : "sell"} />
        <span aria-hidden>/</span>
        <Link href={usedRoutes.wanted} className="inline-flex min-h-11 items-center hover:underline">{c.L("مطلوب", "Wanted")}</Link>
        <span aria-hidden>/</span>
        <span dir="ltr" className="tabular-nums">{w.reference}</span>
      </nav>
      <div className="space-y-2">
        <h1 className="text-2xl font-bold leading-[1.35]">{w.title}</h1>
        <div className="flex flex-wrap gap-1">
          {w.category ? <Pill>{c.cat(w.category)}</Pill> : null}
          {w.brand ? <Pill>{w.brand}</Pill> : null}
          <Pill tone={w.status === "OPEN" ? "success" : "neutral"}>{c.wantedStatus(w.status)}</Pill>
        </div>
      </div>
      {w.description ? <p className="whitespace-pre-line text-[15px] leading-relaxed">{w.description}</p> : null}
      <p className="text-[13px] text-muted-foreground">
        {w.maxBudget ? `${c.L("حتى", "Up to")} ${c.money(w.maxBudget, w.currency)} · ` : ""}
        {c.L("ينتهي", "Expires")} {c.date(w.expiresAt)}
      </p>

      {w.isMine ? (
        <>
          {w.status === "OPEN" ? (
            <button type="button" className={btn.small} disabled={busy === "close"} onClick={() => void run("close", async () => { await usedApi.wantedClose(w.id); load(); }, c.L("أُغلق الإعلان", "Ad closed"))}>
              {c.L("إغلاق الإعلان", "Close the ad")}
            </button>
          ) : null}
          <h2 className="text-base font-bold">
            {c.L("الردود", "Replies")}{" "}
            <span dir="ltr" className="tabular-nums text-muted-foreground">
              ({w.replies?.length ?? 0})
            </span>
          </h2>
          {!w.replies?.length ? <p className="text-sm text-muted-foreground">{c.L("لا ردود بعد. سنخبرك عند وصول رد.", "No replies yet. We will tell you when one arrives.")}</p> : null}
          <ul className="space-y-3">
            {w.replies?.map((r) => {
              const rateOpen = r.reveal && !r.reveal.reviewed && new Date(r.reveal.rateableAt).getTime() <= Date.now();
              return (
                <li key={r.id} className={`${card} space-y-2`}>
                  <SellerLine seller={r.seller} />
                  {r.listing ? (
                    <Link href={usedRoutes.listing(r.listing.id)} className="flex items-center justify-between gap-3 rounded bg-surface-sunken px-3 py-3 hover:bg-muted">
                      <span className="min-w-0 truncate font-medium">{r.listing.title}</span>
                      <span dir="ltr" className="shrink-0 font-bold tabular-nums">{c.amount(r.listing) ?? "—"}</span>
                    </Link>
                  ) : null}
                  {r.note ? <p className="text-sm">{r.note}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btn.small} disabled={busy === r.id} onClick={() => void run(r.id, async () => { setContact(await usedApi.wantedContact(r.id)); if (!r.reveal) load(); })}>
                      <MessageCircle aria-hidden strokeWidth={1.75} />
                      {r.reveal ? c.L("بيانات التواصل", "Contact details") : c.L("تواصل مع البائع", "Contact the seller")}
                    </button>
                    {rateOpen ? (
                      <button type="button" className={btn.small} onClick={() => setRateId(r.reveal!.id)}>
                        <Star aria-hidden strokeWidth={1.75} />
                        {c.L("قيّم البائع", "Rate")}
                      </button>
                    ) : null}
                    {r.seller ? (
                      <button type="button" className={btn.ghost} onClick={() => setReport({ targetType: "SELLER", sellerUserId: r.seller!.userId })}>
                        <Flag aria-hidden strokeWidth={1.75} />
                        {c.L("إبلاغ", "Report")}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          {myReply ? (
            <div className={`${card} space-y-1 text-sm`}>
              <p className="font-medium">{c.L("ردك", "Your reply")}</p>
              {myReply.listing ? <p>{myReply.listing.title}</p> : null}
              {myReply.note ? <p className="text-muted-foreground">{myReply.note}</p> : null}
            </div>
          ) : null}
          {w.status === "OPEN" ? (
            <div className={`${card} space-y-3`}>
              <p className="text-[15px] font-medium">{c.L("رد بأحد إعلاناتك", "Reply with one of your listings")}</p>
              {mine.length ? (
                <select className={input} value={listingId} onChange={(e) => setListingId(e.target.value)} aria-label={c.L("اختر إعلانًا", "Pick a listing")}>
                  <option value="">—</option>
                  {mine.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                </select>
              ) : (
                <p className="text-[13px] text-muted-foreground">{c.L("ليس لديك إعلانات نشطة في هذه الدولة. يمكنك إرسال ملاحظة فقط.", "No active listings in this country; you can send a note only.")}</p>
              )}
              <textarea className={textarea} aria-label={c.L("ملاحظة قصيرة (اختياري)", "Short note (optional)")} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={c.L("ملاحظة قصيرة (اختياري)", "Short note (optional)")} />
              <button
                type="button"
                className={`${btn.primary} w-full`}
                disabled={busy === "reply" || (!listingId && !note.trim())}
                onClick={() => void run("reply", async () => { await usedApi.wantedReply(w.id, { listingId: listingId || undefined, note: note.trim() || undefined }); load(); }, c.L("أُرسل ردك", "Reply sent"))}
              >
                {c.L("أرسل الرد", "Send reply")}
              </button>
            </div>
          ) : null}
          <button type="button" className={btn.ghost} onClick={() => setReport({ targetType: "WANTED", wantedId: w.id })}>
            <Flag aria-hidden strokeWidth={1.75} />
            {c.L("إبلاغ عن الإعلان", "Report this ad")}
          </button>
        </>
      )}
      <ContactDialog contact={contact} onClose={() => setContact(null)} />
      <RateDialog revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); load(); }} />
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
