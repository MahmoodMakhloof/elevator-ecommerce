"use client";

/**
 * The top of the home page. Guests (and the server render, so crawlers) get
 * the S-Customer section; signed-in visitors get the home of their role:
 *   verified/declared technician → S-Tech   (GET /home/technician)
 *   verified/declared company    → S-Company (GET /home/company)
 *   anyone else                  → S-Customer + their latest requests.
 * The declared role is the sign-up answer kept on the device (lib/home/role).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { homeRole, readRoleHint, type SignupRole } from "@/lib/home/role";
import type { CompanyHome as CompanyData, TechnicianHome } from "@/lib/home/types";
import type { PartRequestSummary } from "@/lib/market/types";
import { useAuthStore } from "@/lib/store/auth.store";
import { useV2 } from "@/lib/i18n/v2";
import { useMarket } from "@/components/market/shared";
import { Price } from "@/components/v2/Price";
import { useOnReconnect } from "@/components/v2/StateView";
import { CompanyHome } from "./CompanyHome";
import { CustomerHome } from "./CustomerHome";
import { TechHome } from "./TechHome";
import { greet } from "./parts";
import { PendingAnswersBanner, usePendingAnswers } from "@/components/v10/PendingAnswers";

export function RoleHome() {
  const { user, sessionState } = useAuthStore();
  // Read on the first client render (not in an effect), so a technician never
  // sees the customer home for a frame. Unused until the session is known.
  const [hint] = useState<SignupRole | null>(() => (typeof window === "undefined" ? null : readRoleHint()));

  if (sessionState !== "authenticated" || !user) {
    const pending = sessionState === "unknown";
    // The guest home stays the same node from the server HTML on (crawlers,
    // guests: nothing swaps). While the session loads, a visitor who was
    // signed in last time sees a neutral skeleton instead (session hint CSS).
    return (
      <>
        {pending ? <HomeSkeleton /> : null}
        <div data-guest-only={pending ? "" : undefined}>
          <CustomerHome />
        </div>
      </>
    );
  }
  const role = homeRole(user, hint);
  const verified = !!(user.proType && user.proVerifiedAt);
  return (
    <>
      <HomePending />
      {role === "tech" ? (
        <TechLoader name={user.name} verified={verified} />
      ) : role === "company" ? (
        <CompanyLoader name={user.proCompanyName || user.name} verified={verified} />
      ) : (
        <SignedInCustomer name={user.name} />
      )}
    </>
  );
}

/** «بانتظار إجابتك» above every signed-in home, only when something waits. */
function HomePending() {
  const { total } = usePendingAnswers();
  if (!total) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 lg:px-8">
      <PendingAnswersBanner />
    </div>
  );
}

function useLoad<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setError(false);
    fetcher()
      .then(setData)
      .catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);
  useOnReconnect(load);
  return { data, error, load };
}

function TechLoader({ name, verified }: { name: string; verified: boolean }) {
  const { data, error, load } = useLoad<TechnicianHome>(() => apiClient.getTechnicianHome());
  return <TechHome name={name} verified={verified} data={data} error={error} onRetry={load} />;
}

function CompanyLoader({ name, verified }: { name: string; verified: boolean }) {
  const c = useV2();
  const { data, error, load } = useLoad<CompanyData>(() => apiClient.getCompanyHome());
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(c.ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short" });
  return <CompanyHome name={name} verified={verified} data={data} error={error} onRetry={load} fmtDate={fmtDate} />;
}

function SignedInCustomer({ name }: { name: string }) {
  const c = useV2();
  const { ago } = useMarket();
  const { data } = useLoad(() => apiClient.getMyPartRequests());
  const items: PartRequestSummary[] = (data?.items ?? []).slice(0, 3);
  return (
    <CustomerHome greeting={greet(c, name)}>
      {items.length ? (
        <section className="flex flex-col gap-3 pt-4">
          <div className="flex items-baseline justify-between">
            <h2 className="m-0 text-base font-semibold">{c.home.myRequests}</h2>
            <Link href="/market/requests" className="focus-ring -my-3 flex min-h-11 items-center rounded-xs text-[13px] font-semibold text-action-text">
              {c.home.all}
            </Link>
          </div>
          <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-3">
            {items.map((r) => (
              <li key={r.id}>
                <Link href={`/market/requests/${r.id}`} className="focus-ring press flex h-full flex-col gap-2 rounded-lg bg-card p-4 shadow-1">
                  <span className="truncate text-[15px] font-semibold">{r.title}</span>
                  <span className="text-xs text-muted-foreground tabular">{ago(r.createdAt)}</span>
                  <span className="mt-auto flex items-center justify-between gap-2 text-[13px]">
                    <span className={r.offersCount ? "font-semibold text-action-text" : "text-muted-foreground"}>
                      {r.offersCount ? c.market.offersCount(r.offersCount) : c.home.waiting}
                    </span>
                    {r.bestPrice != null ? <Price amount={r.bestPrice} currency={r.country.currency} decimals={r.country.currencyDecimals} size="sm" /> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </CustomerHome>
  );
}

/** Neutral placeholder of a role home (no role colours: the role is not known yet). */
function HomeSkeleton() {
  return (
    <div data-session-skeleton aria-hidden className="bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-5 pt-4 lg:px-8 lg:py-8">
        <div className="skeleton h-6 w-40 rounded-xs" />
        <div className="grid grid-cols-[2fr_1fr_1fr] gap-2 lg:w-[520px]">
          <div className="skeleton h-[76px] rounded-md" />
          <div className="skeleton h-[76px] rounded-md" />
          <div className="skeleton h-[76px] rounded-md" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-8">
          <div className="skeleton h-[120px] rounded-lg" />
          <div className="skeleton h-[120px] rounded-lg" />
        </div>
      </div>
    </div>
  );
}
