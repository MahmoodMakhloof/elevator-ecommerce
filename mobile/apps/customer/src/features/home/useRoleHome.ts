/**
 * Data for the role homes (S-Tech, S-Company, S-Customer): my requests (the
 * list the app already uses, for prices in the right currency) plus the role
 * summary of API v2 (GET /home/technician | /home/company, docs/API_V2.md §5;
 * null on an older API → everything is derived from the lists). Every source
 * fails on its own: one failing call hides its section, it never blanks the Home.
 */

import {
  homeApi,
  isCustomer,
  isServiceProvider,
  marketApi,
  useApi,
  useSession,
  verificationApi,
  type CompanyHome,
  type Paged,
  type PartRequestSummary,
  type TechnicianHome,
  type UseApiResult,
} from '@montra/core';
import { useEffect } from 'react';
import { effectiveRole, syncedDeviceRole, useAppRole, type AppRole } from '../onboarding/role';

export interface RoleHome {
  role: AppRole;
  signedIn: boolean;
  /** Admin-approved PRO (technician or company). */
  verified: boolean;
  /** A verification is waiting for review. */
  pending: boolean;
  /**
   * The person said OWNER (or nothing) but has a provider profile: the customer
   * Home adds «شغل قريب منك» without becoming the technician Home.
   */
  providerExtras: boolean;
  requests: UseApiResult<Paged<PartRequestSummary>>;
  /** GET /home/technician (technician role only; null on an older API). */
  tech: UseApiResult<TechnicianHome | null>;
  /** GET /home/company (company role only; null on an older API). */
  company: UseApiResult<CompanyHome | null>;
  /** Offers received in the last 24 h per request id (from the role summary). */
  newOffers: Record<string, number>;
  /** Open requests that already have offers and no contact yet: «يحتاج ردك». */
  needsReply: PartRequestSummary[];
  open: PartRequestSummary[];
  refresh: () => Promise<void>;
}

export function useRoleHome(): RoleHome {
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const chosen = useAppRole((s) => s.chosen);
  const roleHydrated = useAppRole((s) => s.hydrated);
  const customer = signedIn && isCustomer(user);
  const declared = user?.declaredRole;

  useEffect(() => {
    void useAppRole.getState().hydrate();
  }, []);

  // Server wins (v11 roles): a device role that disagrees with /auth/me is replaced,
  // so an old A-Welcome «فني» never brings the technician Home back.
  useEffect(() => {
    if (!signedIn || !roleHydrated) return;
    const next = syncedDeviceRole(declared, useAppRole.getState().chosen);
    if (next) useAppRole.getState().choose(next);
  }, [signedIn, roleHydrated, declared]);

  // Only needed to know a pending application's type (the Home follows it before approval).
  const verification = useApi(() => verificationApi.myVerification(), [user?.id], { enabled: customer && !user?.proType });
  const requests = useApi(() => marketApi.listMyRequests({ page: 1, limit: 10 }), [user?.id], { enabled: signedIn });

  const latest = verification.data?.latest;
  const pending = latest?.status === 'PENDING';
  // declaredRole from the server decides; a pending application no longer switches the Home.
  const role = effectiveRole(user, chosen, signedIn);
  const providerExtras = customer && role === 'OWNER' && isServiceProvider(user);
  const tech = useApi((signal) => homeApi.technicianHome(signal), [user?.id, role], { enabled: customer && (role === 'TECHNICIAN' || providerExtras) });
  const company = useApi((signal) => homeApi.companyHome(signal), [user?.id, role], { enabled: customer && role === 'COMPANY' });

  const items = requests.data?.items ?? [];
  const open = items.filter((r) => r.status === 'OPEN');
  const waiting = tech.data?.waitingForYou ?? null;
  const newOffers: Record<string, number> = {};
  for (const w of waiting ?? []) newOffers[w.id] = w.newOffersCount;
  for (const p of company.data?.projectRequests ?? []) newOffers[p.id] = p.newOffersCount;
  // The server knows who was already contacted; without it, every open request with offers.
  const needsReply = waiting
    ? (waiting.map((w) => open.find((r) => r.id === w.id)).filter(Boolean) as PartRequestSummary[])
    : open.filter((r) => r.offersCount > 0);

  return {
    role,
    signedIn,
    // `proType` is only set once an admin approved the application.
    // Verified for THIS Home's role (owner, 2026-12-21): a verified technician who
    // declares «شركة» is not a verified company.
    verified: !!user?.proVerifiedAt && user?.proType === (role === 'COMPANY' ? 'COMPANY' : 'TECHNICIAN'),
    pending,
    providerExtras,
    requests,
    tech,
    company,
    newOffers,
    needsReply,
    open,
    refresh: async () => {
      await Promise.all([
        requests.refresh(),
        (role === 'TECHNICIAN' || providerExtras) && customer ? tech.refresh() : undefined,
        role === 'COMPANY' && customer ? company.refresh() : undefined,
        customer && !user?.proType ? verification.refresh() : undefined,
      ]);
    },
  };
}

/** «صباح الخير» before noon, «مساء الخير» after (device clock). */
export function greetingKey(now = new Date()): 'morning' | 'evening' {
  return now.getHours() < 12 ? 'morning' : 'evening';
}

/** First word of a display name («أحمد عبد الرحمن» → «أحمد»). */
export function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}
