"use client";

/**
 * TRUST PROFILE — one card per user across the markets (docs/TRUST_PROFILE.md).
 * Same file in frontend-client and frontend-trader; it rides the used-market
 * adapter (own axios session + locale), and reuses StarsView/Pill/card from the
 * used-market kit. The API only returns the privacy-safe subset: no contact
 * data, report details or reviewer identities.
 */
import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { usedHttp, useUsedLocale } from "@/lib/used/adapter";
import { Pill, RatingText, card } from "@/components/used/kit";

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

export function useTrust(target: TrustTarget) {
  const [data, setData] = useState<PublicTrust | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");
  const key = path(target);
  useEffect(() => {
    let live = true;
    setState("loading");
    usedHttp
      .get<PublicTrust>(key)
      .then((r) => live && (setData(r.data), setState("ok")))
      .catch(() => live && setState("none"));
    return () => {
      live = false;
    };
  }, [key]);
  return { data, state };
}

const BADGE: Record<string, [string, string]> = {
  VERIFIED: ["موثّق", "Verified"],
  CONFIRMED_DEALS: ["صفقات مؤكدة", "Confirmed deals"],
  TOP_RATED: ["تقييم مرتفع", "Top rated"],
};

export function TrustCard({ target, title = true }: { target: TrustTarget; title?: boolean }) {
  const ar = useUsedLocale() === "ar";
  const L = (a: string, e: string) => (ar ? a : e);
  const { data: t, state } = useTrust(target);
  if (state === "loading") return null;
  if (state === "none" || !t) return null;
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
  return (
    <section className={`${card} space-y-3`} aria-label={L("ملف الثقة", "Trust profile")}>
      {title ? <h2 className="text-base font-bold">{L("ملف الثقة", "Trust profile")}</h2> : null}
      <div className="flex flex-wrap items-center gap-2">
        {t.badges.map((b) => (
          <Pill key={b} tone="success">
            <BadgeCheck aria-hidden strokeWidth={1.75} />
            {ar ? BADGE[b][0] : BADGE[b][1]}
          </Pill>
        ))}
        {t.verifications.phone ? <Pill>{L("رقم موبايل مؤكَّد", "Phone confirmed")}</Pill> : null}
        {t.verifications.business ? <Pill>{L("نشاط تجاري موثّق", "Verified business")}</Pill> : null}
        {t.verifications.professional ? <Pill>{t.verifications.professional === "COMPANY" ? L("شركة موثّقة", "Verified company") : L("فني موثّق", "Verified technician")}</Pill> : null}
      </div>
      <div className="text-sm">
        {t.ratings.overall.count ? (
          <span>
            <RatingText rating={t.ratings.overall.average} count={t.ratings.overall.count} /> {L("تقييمًا من كل الأسواق", "ratings across all markets")}
          </span>
        ) : (
          <span className="text-muted-foreground">{L("لا تقييمات بعد", "No ratings yet")}</span>
        )}
      </div>
      <ul className="grid gap-1 text-[13px] text-muted-foreground sm:grid-cols-3">
        {rows.filter(([, r]) => r.count > 0).map(([label, r]) => (
          <li key={label}>{label}: <span dir="ltr" className="tabular-nums">{r.average.toFixed(1)} ({r.count})</span></li>
        ))}
      </ul>
      <p className="text-sm">
        {L("صفقات مؤكدة", "Confirmed deals")}: <strong>{t.deals.total}</strong>
        {t.deals.total > 0 ? <span className="text-[13px] text-muted-foreground"> — {dealRows.filter(([, n]) => n > 0).map(([l, n]) => `${l} ${n}`).join("، ")}</span> : null}
      </p>
      <p className="text-[13px] text-muted-foreground">
        {L("بلاغات مؤكَّدة من الإدارة", "Reports upheld by admins")}: {t.reports.count} · {L("عضو منذ", "Member since")} {new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium" }).format(new Date(t.memberSince))}
      </p>
    </section>
  );
}
