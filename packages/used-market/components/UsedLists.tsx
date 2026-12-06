"use client";

/** USED-MARKET — my listings, saved listings, sellers I contacted, a seller's page. Same file in frontend-trader. */
import { TrustCard } from "@/components/trust/TrustCard";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usedApi, usedError } from "@/lib/used/api";
import { notify, usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { ContactRow, Listing, ListingStatus, Page, SellerPage, UsedDealOutcome } from "@/lib/used/types";
import { BackToUsed, Chip, ListingCard, OwnerQuickActions, Pager, RateDialog, ReportDialog, SellerLine, StarsView, UsedEmpty, UsedPrice, btn, card, useUsedCopy, type ReportTarget } from "./kit";

function useSignedInOnly() {
  const session = useUsedSession();
  useEffect(() => {
    if (!session.loading && !session.signedIn) session.requireSignIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.loading, session.signedIn]);
  return session.signedIn;
}

const STATUSES: Array<ListingStatus | ""> = ["", "ACTIVE", "PENDING_REVIEW", "RESERVED", "SOLD", "EXPIRED", "REJECTED"];

/** «إعلاناتي» (sell side). `?status=` comes from the status shortcuts on the home; pages wrap it in <Suspense>. */
export function UsedMine() {
  const c = useUsedCopy();
  const ok = useSignedInOnly();
  const initial = useSearchParams().get("status") as ListingStatus | null;
  const [status, setStatus] = useState<ListingStatus | "">(initial && STATUSES.includes(initial) ? initial : "");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<(Page<Listing> & { counts: Partial<Record<ListingStatus, number>> }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ok) return;
    usedApi.mine({ status: status || undefined, page, limit: 20 }).then(setData).catch((e) => setError(usedError(e, c.L("تعذّر التحميل", "Could not load"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, status, page]);
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <BackToUsed side="sell" />
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{c.L("إعلاناتي", "My listings")}</h1>
        <Link href={usedRoutes.create} className={btn.primary}>{c.L("اعرض قطعتك", "List your part")}</Link>
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {STATUSES.map((s) => (
          <Chip key={s || "all"} active={status === s} onClick={() => { setStatus(s); setPage(1); }}>
            {s ? `${c.status(s)}${data?.counts[s] ? ` (${data.counts[s]})` : ""}` : c.L("الكل", "All")}
          </Chip>
        ))}
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {data && !data.items.length ? (
        <UsedEmpty title={c.L("اعرض قطعتك في دقيقة", "List your part in a minute")} body={c.L("صوّر القطعة وحدّد السعر، ويتواصل معك المشترون مباشرة.", "Take a photo, set the price, and buyers contact you directly.")} />
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {data?.items.map((l) => (
          <div key={l.id} className="space-y-2">
            {/* sellerView: views, contacts and the buyers who confirmed buying (deal confirmation) */}
            <ListingCard item={l} showStatus sellerView />
            <OwnerQuickActions item={l} onChanged={(n) => setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === n.id ? n : x)) } : d))} />
          </div>
        ))}
      </div>
      {data ? <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} /> : null}
    </div>
  );
}

export function UsedFavorites() {
  const c = useUsedCopy();
  const ok = useSignedInOnly();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Listing> | null>(null);
  useEffect(() => {
    if (ok) usedApi.favorites(page).then(setData).catch(() => setData({ items: [], total: 0, page, limit: 30 }));
  }, [ok, page]);
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <BackToUsed />
      <h1 className="text-2xl font-bold">{c.L("المحفوظة", "Saved")}</h1>
      {data && !data.items.length ? (
        <UsedEmpty
          title={c.L("لم تحفظ أي قطعة بعد", "You have not saved a part yet")}
          body={c.L("اضغط «حفظ» في صفحة أي إعلان لتجده هنا.", "Click «Save» on any listing to find it here.")}
          action={<Link href={usedRoutes.home} className={btn.outline}>{c.L("تصفّح القطع", "Browse parts")}</Link>}
        />
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">{data?.items.map((l) => <ListingCard key={l.id} item={l} showStatus />)}</div>
      {data ? <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} /> : null}
    </div>
  );
}

export function UsedContacts() {
  const c = useUsedCopy();
  const ok = useSignedInOnly();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<ContactRow> | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const load = useCallback(() => {
    usedApi.contacts(page).then(setData).catch(() => setData({ items: [], total: 0, page, limit: 30 }));
  }, [page]);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <BackToUsed />
      <h1 className="text-2xl font-bold">{c.L("بائعون تواصلت معهم", "Sellers you contacted")}</h1>
      {data && !data.items.length ? (
        <UsedEmpty
          title={c.L("لم تتواصل مع أي بائع بعد", "You have not contacted a seller yet")}
          body={c.L("اضغط «تواصل» في صفحة أي إعلان، وستجد البائع هنا لتقييمه.", "Click «Contact» on any listing; the seller appears here so you can rate them.")}
          action={<Link href={usedRoutes.home} className={btn.outline}>{c.L("تصفّح القطع", "Browse parts")}</Link>}
        />
      ) : null}
      <ul className="space-y-3">
        {data?.items.map((r) => {
          const open = new Date(r.rateableAt).getTime() <= Date.now();
          return (
            <li key={r.id} className={`${card} space-y-1`}>
              {r.listing ? (
                <Link href={usedRoutes.listing(r.listing.id)} className="font-semibold hover:underline">{r.listing.title}</Link>
              ) : (
                <p className="font-semibold">{c.L("رد على إعلان «مطلوب»", "Reply to a wanted ad")}</p>
              )}
              {r.listing ? <UsedPrice item={r.listing} /> : null}
              <SellerLine seller={r.seller} />
              <p className="text-xs text-gray-500">{c.date(r.createdAt)}</p>
              <UsedDealRow row={r} onDone={load} />
              {r.review ? (
                <StarsView rating={r.review.rating} />
              ) : open ? (
                <button type="button" className={btn.outline} onClick={() => setRateId(r.id)}>★ {c.L("قيّم البائع", "Rate the seller")}</button>
              ) : (
                <p className="text-xs text-gray-500">{c.L("يمكنك التقييم بعد", "You can rate after")} {c.date(r.rateableAt, true)}</p>
              )}
            </li>
          );
        })}
      </ul>
      {data ? <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} /> : null}
      <RateDialog revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); load(); }} />
    </div>
  );
}

const DEAL_LABELS: Record<UsedDealOutcome, [string, string]> = {
  BOUGHT: ["نعم، اشتريته", "Yes, I bought it"],
  NOT_YET: ["ليس بعد", "Not yet"],
  BOUGHT_ELSEWHERE: ["اشتريت من مكان آخر", "Bought elsewhere"],
  GAVE_UP: ["لم أعد أحتاجه", "No longer needed"],
};

/** «اشتريت الإعلان ده؟» on a contact row (deal confirmation, COMPLETE-MARKET). */
function UsedDealRow({ row, onDone }: { row: ContactRow; onDone: () => void }) {
  const c = useUsedCopy();
  const [outcome, setOutcome] = useState<UsedDealOutcome | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  if (row.deal && row.deal.outcome !== "NOT_YET") {
    return <p className="text-xs font-medium text-gray-700">{c.L("إجابتك:", "Your answer:")} {c.L(...DEAL_LABELS[row.deal.outcome])}</p>;
  }
  if (!row.dealCard) return null;
  const send = async () => {
    if (!outcome) return;
    const n = Number(amount.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,\s]/g, ""));
    setBusy(true);
    try {
      await usedApi.answerDeal(row.id, { outcome, amount: (outcome === "BOUGHT" || outcome === "BOUGHT_ELSEWHERE") && n > 0 ? n : undefined });
      notify.ok(c.L("شكرًا، سجّلنا إجابتك", "Thanks, your answer is saved"));
      onDone();
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر حفظ الإجابة", "Could not save your answer")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2 rounded-lg bg-gray-50 p-2">
      <p className="text-sm font-semibold">{c.L("هل اشتريت هذا الإعلان؟", "Did you buy this listing?")}</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DEAL_LABELS) as UsedDealOutcome[]).map((o) => (
          <Chip key={o} active={outcome === o} onClick={() => setOutcome(o)}>
            {c.L(...DEAL_LABELS[o])}
          </Chip>
        ))}
      </div>
      {outcome === "BOUGHT" || outcome === "BOUGHT_ELSEWHERE" ? (
        <input className="w-40 rounded-md border px-2 py-1 text-sm" dir="ltr" inputMode="decimal" maxLength={12} placeholder={c.L("بكم تقريبًا؟", "About how much?")} value={amount} onChange={(e) => setAmount(e.target.value)} />
      ) : null}
      <button type="button" className={btn.primary} disabled={!outcome || busy} onClick={() => void send()}>
        {c.L("إرسال", "Send")}
      </button>
    </div>
  );
}

export function UsedSeller({ userId, initial }: { userId: string; initial?: SellerPage | null }) {
  const c = useUsedCopy();
  const session = useUsedSession();
  const [data, setData] = useState<SellerPage | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  useEffect(() => {
    if (!initial) usedApi.sellerPage(userId).then(setData).catch((e) => setError(usedError(e, c.L("البائع غير موجود", "Seller not found"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  if (!data) return <div className="px-4 py-10 text-center text-gray-600">{error ?? "…"}</div>;
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <BackToUsed />
      <div className={`${card} space-y-2`}>
        <h1 className="text-2xl font-bold">{data.seller.name}</h1>
        <SellerLine seller={data.seller} link={false} />
        <p className="text-xs text-gray-500">{c.L("عضو منذ", "Member since")} {c.date(data.seller.memberSince)}</p>
        <button type="button" className={btn.ghost} onClick={() => session.requireSignIn() && setReport({ targetType: "SELLER", sellerUserId: data.seller.userId })}>
          {c.L("إبلاغ عن البائع", "Report this seller")}
        </button>
      </div>
      <TrustCard target={{ by: "user", id: data.seller.userId }} />
      <h2 className="text-lg font-bold">{c.L("إعلانات البائع", "Listings")} ({data.listingsTotal})</h2>
      <div className="grid gap-3 md:grid-cols-2">{data.listings.map((l) => <ListingCard key={l.id} item={l} />)}</div>
      <h2 className="text-lg font-bold">{c.L("التقييمات", "Ratings")}</h2>
      {data.reviews.length ? (
        <ul className="space-y-2">
          {data.reviews.map((r) => (
            <li key={r.id} className={card}>
              <StarsView rating={r.rating} />
              {r.comment ? <p className="text-sm">{r.comment}</p> : null}
              <p className="text-xs text-gray-500">{[r.author, c.date(r.createdAt)].filter(Boolean).join(" · ")}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">{c.L("لا تقييمات بعد", "No ratings yet")}</p>
      )}
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
