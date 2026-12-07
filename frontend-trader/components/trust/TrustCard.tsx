"use client";

/**
 * TRUST PROFILE — one card per user across the markets (docs/TRUST_PROFILE.md).
 * Same file in frontend-client and frontend-trader; it rides the used-market
 * adapter (own axios session + locale) and is drawn on the design tokens with
 * Lucide icons (no glyphs). The API only returns the privacy-safe subset: no contact
 * data, report details or reviewer identities.
 */
import { useEffect, useState } from "react";
import { usedHttp, useUsedLocale } from "@/lib/used/adapter";
import { BadgeCheck, Star } from "lucide-react";

interface Rating { average: number; count: number }
export interface PublicTrust {
  userId: string;
  displayName: string;
  kind: "TRADER" | "FACTORY" | "TECHNICIAN" | "COMPANY" | "INDIVIDUAL";
  memberSince: string;
  verifications: { phone: boolean; business: boolean; professional: "TECHNICIAN" | "COMPANY" | null };
  ratings: { overall: Rating; openMarket: Rating; services: Rating; used: Rating };
  deals: { total: number; openMarket: number; services: number; used: number; tenders: number };
  reports: { count: number };
  badges: Array<"VERIFIED" | "CONFIRMED_DEALS" | "TOP_RATED">;
}

export type TrustTarget = { by: "user" | "provider" | "trader"; id: string } | { by: "me" };

const path = (t: TrustTarget) => (t.by === "me" ? "/trust/me" : t.by === "user" ? `/trust/${t.id}` : `/trust/${t.by}/${t.id}`);

/**
 * 404 = this account has no public trust card (store-only and tender-only
 * suppliers stay anonymous): "none", never an error. Anything else that fails
 * is "error" (the card hides on public pages; the owner's own page can retry).
 */
export function useTrust(target: TrustTarget) {
  const [data, setData] = useState<PublicTrust | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const key = path(target);
  useEffect(() => {
    let live = true;
    setState("loading");
    usedHttp
      .get<PublicTrust>(key)
      .then((r) => live && (setData(r.data), setState("ok")))
      .catch((err: { response?: { status?: number } }) => live && setState(err?.response?.status === 404 ? "none" : "error"));
    return () => {
      live = false;
    };
  }, [key, attempt]);
  return { data, state, retry: () => setAttempt((n) => n + 1) };
}

const BADGE: Record<string, [string, string]> = {
  VERIFIED: ["موثّق", "Verified"],
  CONFIRMED_DEALS: ["صفقات مؤكدة", "Confirmed deals"],
  TOP_RATED: ["تقييم مرتفع", "Top rated"],
};

export function TrustCard({ target, title = true, showError = false }: { target: TrustTarget; title?: boolean; showError?: boolean }) {
  const ar = useUsedLocale() === "ar";
  const L = (a: string, e: string) => (ar ? a : e);
  const { data: t, state, retry } = useTrust(target);
  if (state === "loading") return <div aria-busy className="skeleton h-40 rounded-lg" />;
  if (state === "error" && showError) {
    return (
      <p role="alert" className="m-0 flex flex-wrap items-center gap-2 rounded-lg bg-card p-4 text-sm text-destructive shadow-1">
        {L("تعذّر تحميل ملف الثقة.", "Could not load the trust profile.")}
        <button type="button" onClick={retry} className="min-h-11 rounded-md px-2 font-semibold text-action-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {L("أعد المحاولة", "Try again")}
        </button>
      </p>
    );
  }
  // 404 (no public card for this account) and, on public pages, any failure: nothing to show.
  if (state !== "ok" || !t) return null;
  const rows: Array<[string, Rating]> = [
    [L("السوق المفتوح", "Open market"), t.ratings.openMarket],
    [L("الخدمات", "Services"), t.ratings.services],
    [L("المستعمل", "Used market"), t.ratings.used],
  ];
  const dealRows: Array<[string, number]> = [
    [L("السوق المفتوح", "Open market"), t.deals.openMarket],
    [L("الخدمات", "Services"), t.deals.services],
    [L("المستعمل", "Used market"), t.deals.used],
    [L("المناقصات", "Tenders"), t.deals.tenders],
  ];
  const chips: string[] = [
    ...t.badges.filter((b) => b !== "VERIFIED").map((b) => (ar ? BADGE[b][0] : BADGE[b][1])),
    ...(t.verifications.phone ? [L("رقم موبايل مؤكَّد", "Phone confirmed")] : []),
    ...(t.verifications.business ? [L("نشاط تجاري موثّق", "Verified business")] : []),
  ];
  const verified = t.badges.includes("VERIFIED") || !!t.verifications.professional;
  const since = new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium" }).format(new Date(t.memberSince));
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" aria-label={L("ملف الثقة", "Trust profile")}>
      {title ? <h2 className="m-0 text-base font-bold">{L("ملف الثقة", "Trust profile")}</h2> : null}
      {verified && (
        <p className="m-0 flex items-center gap-2 text-[15px] font-medium text-action-text">
          <BadgeCheck aria-hidden className="size-5" strokeWidth={1.75} />
          {t.verifications.professional === "COMPANY"
            ? L("شركة موثّقة", "Verified company")
            : t.verifications.professional === "TECHNICIAN"
              ? L("فني موثّق", "Verified technician")
              : L("موثّق", "Verified")}
        </p>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <span key={c} className="rounded-xs bg-divider px-2 py-1 text-xs font-medium text-muted-foreground">
              {c}
            </span>
          ))}
        </div>
      )}
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-divider pt-3 text-sm sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{L("التقييم في كل الأسواق", "Rating across markets")}</dt>
          <dd className="m-0 flex items-center gap-1 text-[15px] font-bold tabular">
            {t.ratings.overall.count ? (
              <>
                <Star aria-hidden className="size-4 fill-signal text-signal" strokeWidth={1.5} />
                <bdi dir="ltr">{t.ratings.overall.average.toFixed(1)}</bdi>
                <bdi dir="ltr" className="text-[13px] font-normal text-muted-foreground">({t.ratings.overall.count})</bdi>
              </>
            ) : (
              <span className="text-[13px] font-normal text-muted-foreground">{L("لا تقييمات بعد", "No ratings yet")}</span>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{L("صفقات مؤكدة", "Confirmed deals")}</dt>
          <dd className="m-0 text-[15px] font-bold tabular">{t.deals.total}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{L("عضو منذ", "Member since")}</dt>
          <dd className="m-0 text-[15px] font-medium">{since}</dd>
        </div>
      </dl>
      {(rows.some(([, r]) => r.count > 0) || t.deals.total > 0) && (
        <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
          {rows
            .filter(([, r]) => r.count > 0)
            .map(([label, r]) => `${label} ${r.average.toFixed(1)} (${r.count})`)
            .concat(dealRows.filter(([, n]) => n > 0).map(([l, n]) => `${L("صفقات", "Deals")} ${l} ${n}`))
            .join(" · ")}
        </p>
      )}
      <p className="m-0 text-xs text-muted-foreground">
        {L("بلاغات أكّدتها الإدارة", "Reports upheld by admins")}: <span className="tabular">{t.reports.count}</span>
      </p>
    </section>
  );
}
