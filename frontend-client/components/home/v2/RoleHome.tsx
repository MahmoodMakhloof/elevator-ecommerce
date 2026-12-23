"use client";

/**
 * The top of the home page. Guests (and the server render, so crawlers) get
 * the S-Customer section; signed-in visitors get the home of their role:
 *   declared technician → S-Tech   (GET /home/technician)
 *   declared company    → S-Company (GET /home/company)
 *   owner / none        → RoleHero (greeting, assistant), then everything they asked
 *                         for (useMyActivity: price requests, technicians and
 *                         companies, orders, tenders, contracts): what waits for a
 *                         reply first, then what is running. The services
 *                         (ServicesSection) follow, as for a guest.
 * v11 roles: the server's declaredRole decides (lib/home/role); the device hint
 * from sign-up is rewritten to match it (server wins).
 */
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { homeRole, syncRoleHint } from "@/lib/home/role";
import type { CompanyHome as CompanyData, TechnicianHome } from "@/lib/home/types";
import { servicesApi } from "@/app/technicians/_lib/api";
import { contractsApi } from "@/app/technicians/_lib/contracts";
import { useProStatus } from "@/lib/hooks/useProStatus";
import { tendersApi } from "@/lib/tenders/api";
import { useAuthStore } from "@/lib/store/auth.store";
import { useV2 } from "@/lib/i18n/v2";
import { ReplyRequests, RequestRows } from "@/components/market/RequestList";
import { useMyActivity } from "@/components/market/useMyActivity";
import { useOnReconnect } from "@/components/v2/StateView";
import { CompanyHome } from "./CompanyHome";
import type { JobEntry } from "./NearbyJobs";
import { entriesOfActivity } from "./OfferRows";
import { RoleHero } from "./RoleHero";
import { TechHome } from "./TechHome";
import { HomeSection, greet } from "./parts";
import { PendingAnswersBanner, usePendingAnswers } from "@/components/v10/PendingAnswers";

export function RoleHome() {
  const { user, sessionState } = useAuthStore();
  const declared = user?.declaredRole;
  // Server wins: a stale «من أنت؟» answer on this device is replaced by the account's.
  useEffect(() => {
    if (sessionState === "authenticated" && user) syncRoleHint(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState, declared]);

  if (sessionState !== "authenticated" || !user) {
    // Guests (and crawlers) get the v11 hero in HomeContent, not a second
    // customer hero here (home audit 2026-12-07: two heroes in a row). While
    // the session loads, a visitor who was signed in last time sees a neutral
    // skeleton (session hint CSS; display:none for everyone else).
    return sessionState === "unknown" ? <HomeSkeleton /> : null;
  }
  const role = homeRole(user);
  return (
    <>
      {role === "tech" ? (
        <TechLoader name={user.name} />
      ) : role === "company" ? (
        <CompanyLoader name={user.proCompanyName || user.name} provider={!!user.serviceProviderId} />
      ) : (
        <SignedInCustomer name={user.name} />
      )}
      {/* Under the role's own home, not above its hero (owner, 2026-12-19). */}
      <HomePending />
    </>
  );
}

/** «بانتظار إجابتك» under every signed-in home, only when something waits. */
function HomePending() {
  const { total } = usePendingAnswers();
  if (!total) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 lg:px-8">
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

function TechLoader({ name }: { name: string }) {
  const pro = useProStatus();
  const { data, error, load } = useLoad<TechnicianHome>(() => apiClient.getTechnicianHome());
  const { entries } = useMyActivity({ requests: false });
  return <TechHome name={name} pro={pro} data={data} others={entriesOfActivity(entries ?? [])} error={error} onRetry={load} />;
}

function CompanyLoader({ name, provider }: { name: string; provider: boolean }) {
  const pro = useProStatus();
  const verified = pro.state === "verified";
  const c = useV2();
  const { data, error, load } = useLoad<CompanyData>(() => apiClient.getCompanyHome());
  // Extras: each one failing only leaves its own rows out.
  const requests = useLoad(() => apiClient.getMyPartRequests());
  const { entries } = useMyActivity({ requests: false });
  const jobs = useLoad<JobEntry[]>(() =>
    provider
      ? servicesApi
          .inbox("new")
          .then((r) => r.items.slice(0, 3).map((j) => ({ id: j.id, title: j.title, urgent: j.urgent, createdAt: j.createdAt, distanceKm: null, offered: !!j.myOffer })))
      : Promise.resolve([]),
  );
  // Tenders and maintenance contracts are for verified companies, once their service profile exists.
  const working = verified && provider;
  const bids = useLoad<number | null>(() => (working ? tendersApi.browse({}).then((r) => r.total) : Promise.resolve(null)));
  const contracts = useLoad<number | null>(() => (working ? contractsApi.providerList("ACTIVE").then((r) => r.total) : Promise.resolve(null)));
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(c.ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short" });
  return (
    <CompanyHome
      name={name}
      pro={pro}
      data={data}
      requests={requests.data?.items ?? []}
      others={entriesOfActivity(entries ?? [])}
      hasProfile={provider}
      jobs={jobs.data ?? []}
      openTenders={bids.data}
      activeContracts={contracts.data}
      error={error}
      onRetry={load}
      fmtDate={fmtDate}
    />
  );
}

/** How many of each kind the home shows; «الكل» has the rest. */
const HOME_ROWS = 3;

function SignedInCustomer({ name }: { name: string }) {
  const c = useV2();
  const { entries } = useMyActivity();
  const reply = (entries ?? []).filter((e) => e.group === "reply").slice(0, HOME_ROWS);
  const running = (entries ?? []).filter((e) => e.group === "running").slice(0, HOME_ROWS);
  const all = { href: "/requests", label: c.home.all };
  return (
    <div data-v2 className="bg-background">
      <RoleHero id="owner" title={greet(c, name)} askPlaceholder={c.home.roleHero.askOwner} />
      {reply.length || running.length ? (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pt-5 lg:px-8 lg:pt-8">
          {reply.length ? (
            <HomeSection title={c.home.needsReply} action={all} loading={false} error={false} onRetry={() => undefined}>
              <ReplyRequests entries={reply} className={reply.length > 1 ? "lg:grid lg:grid-cols-2 lg:gap-4" : undefined} />
            </HomeSection>
          ) : null}
          {running.length ? (
            <HomeSection title={c.home.running} action={reply.length ? undefined : all} loading={false} error={false} onRetry={() => undefined}>
              <RequestRows entries={running} />
            </HomeSection>
          ) : null}
        </div>
      ) : null}
    </div>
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
