"use client";

/** USED-MARKET — my listings, saved listings, sellers I contacted, a seller's page. Same file in frontend-trader. */
import { TrustCard } from "@/components/trust/TrustCard";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usedApi, usedError } from "@/lib/used/api";
import { notify, usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { ContactRow, Listing, ListingStatus, Page, SellerPage, UsedDealOutcome } from "@/lib/used/types";
import { Flag, Plus, Star } from "lucide-react";
import { BackToUsed, Chip, ListingCard, ListingSkeleton, OwnerQuickActions, Pager, RateDialog, ReportDialog, SellerLine, StarsView, UsedEmpty, UsedError, UsedHeader, UsedPrice, btn, card, input, useUsedCopy, type ReportTarget } from "./kit";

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
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ok) return;
    setError(null);
    usedApi.mine({ status: status || undefined, page, limit: 20 }).then(setData).catch((e) => setError(usedError(e, c.L("تعذّر التحميل", "Could not load"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, status, page, attempt]);
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <BackToUsed side="sell" />
      <UsedHeader
        title={c.L("إعلاناتي", "My listings")}
        action={
          <Link href={usedRoutes.create} className={btn.primary}>
            <Plus aria-hidden strokeWidth={1.75} />
            {c.L("اعرض قطعتك", "List your part")}
          </Link>
        }
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
        {STATUSES.map((s) => (
          <Chip key={s || "all"} active={status === s} onClick={() => { setStatus(s); setPage(1); }}>
            {s ? c.status(s) : c.L("الكل", "All")}
            {s && data?.counts[s] ? (
              <span dir="ltr" className="tabular-nums opacity-80">
                ({data.counts[s]})
              </span>
            ) : null}
          </Chip>
        ))}
      </div>
      {error ? <UsedError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {ok && !data && !error ? <ListingSkeleton /> : null}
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
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ok) return;
    setError(null);
    usedApi.favorites(page).then(setData).catch((e) => setError(usedError(e, c.L("تعذّر التحميل", "Could not load"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, page, attempt]);
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <BackToUsed />
      <UsedHeader title={c.L("المحفوظة", "Saved")} />
      {error ? <UsedError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {ok && !data && !error ? <ListingSkeleton /> : null}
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
  const [error, setError] = useState<string | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    usedApi.contacts(page).then(setData).catch((e) => setError(usedError(e, c.L("تعذّر التحميل", "Could not load"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <BackToUsed />
      <UsedHeader title={c.L("بائعون تواصلت معهم", "Sellers you contacted")} />
      {error ? <UsedError message={error} onRetry={load} /> : null}
      {ok && !data && !error ? <ListingSkeleton count={2} /> : null}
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
            <li key={r.id} className={`${card} space-y-2`}>
              {r.listing ? (
                <Link href={usedRoutes.listing(r.listing.id)} className="text-[15px] font-medium hover:underline">{r.listing.title}</Link>
              ) : (
                <p className="text-[15px] font-medium">{c.L("رد على إعلان «مطلوب»", "Reply to a wanted ad")}</p>
              )}
              {r.listing ? <UsedPrice item={r.listing} /> : null}
              <SellerLine seller={r.seller} />
              <p className="text-[13px] text-muted-foreground">{c.date(r.createdAt)}</p>
              <UsedDealRow row={r} onDone={load} />
              {r.review ? (
                <StarsView rating={r.review.rating} />
              ) : open ? (
                <button type="button" className={btn.small} onClick={() => setRateId(r.id)}>
                  <Star aria-hidden strokeWidth={1.75} />
                  {c.L("قيّم البائع", "Rate the seller")}
                </button>
              ) : (
                <p className="text-[13px] text-muted-foreground">{c.L("يمكنك التقييم بعد", "You can rate after")} {c.date(r.rateableAt, true)}</p>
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
    return <p className="text-[13px] font-medium text-muted-foreground">{c.L("إجابتك:", "Your answer:")} {c.L(...DEAL_LABELS[row.deal.outcome])}</p>;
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
    <div className="space-y-3 border-t border-divider pt-3">
      <p className="text-sm font-medium">{c.L("هل اشتريت هذا الإعلان؟", "Did you buy this listing?")}</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DEAL_LABELS) as UsedDealOutcome[]).map((o) => (
          <Chip key={o} active={outcome === o} onClick={() => setOutcome(o)}>
            {c.L(...DEAL_LABELS[o])}
          </Chip>
        ))}
      </div>
      {outcome === "BOUGHT" || outcome === "BOUGHT_ELSEWHERE" ? (
        <input className={`${input} max-w-48`} dir="ltr" inputMode="decimal" maxLength={12} aria-label={c.L("بكم تقريبًا؟", "About how much?")} placeholder={c.L("بكم تقريبًا؟", "About how much?")} value={amount} onChange={(e) => setAmount(e.target.value)} />
      ) : null}
      <button type="button" className={btn.small} disabled={!outcome || busy} onClick={() => void send()}>
        {c.L("أرسل الإجابة", "Send answer")}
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
  const load = useCallback(() => {
    setError(null);
    usedApi.sellerPage(userId).then(setData).catch((e) => setError(usedError(e, c.L("البائع غير موجود", "Seller not found"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  useEffect(() => {
    if (!initial) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  if (!data) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <BackToUsed />
        {error ? <UsedError message={error} onRetry={load} /> : <ListingSkeleton />}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <BackToUsed />
      <div className={`${card} space-y-2`}>
        <h1 className="text-2xl font-bold leading-[1.35]">{data.seller.name}</h1>
        <SellerLine seller={data.seller} link={false} />
        <p className="text-[13px] text-muted-foreground">
          {c.L("عضو منذ", "Member since")} {c.date(data.seller.memberSince)}
        </p>
        <button type="button" className={btn.ghost} onClick={() => session.requireSignIn() && setReport({ targetType: "SELLER", sellerUserId: data.seller.userId })}>
          <Flag aria-hidden strokeWidth={1.75} />
          {c.L("إبلاغ عن البائع", "Report this seller")}
        </button>
      </div>
      <TrustCard target={{ by: "user", id: data.seller.userId }} />
      <h2 className="text-base font-bold">
        {c.L("إعلانات البائع", "Listings")}{" "}
        <span dir="ltr" className="tabular-nums text-muted-foreground">
          ({data.listingsTotal})
        </span>
      </h2>
      <div className="grid gap-3 md:grid-cols-2">{data.listings.map((l) => <ListingCard key={l.id} item={l} />)}</div>
      <h2 className="text-base font-bold">{c.L("التقييمات", "Ratings")}</h2>
      {data.reviews.length ? (
        <ul className="divide-y divide-divider rounded-lg bg-card px-4 shadow-1">
          {data.reviews.map((r) => (
            <li key={r.id} className="space-y-1 py-4">
              <StarsView rating={r.rating} />
              {r.comment ? <p className="text-sm leading-relaxed">{r.comment}</p> : null}
              <p className="text-[13px] text-muted-foreground">{[r.author, c.date(r.createdAt)].filter(Boolean).join(" · ")}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{c.L("لا تقييمات بعد", "No ratings yet")}</p>
      )}
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
