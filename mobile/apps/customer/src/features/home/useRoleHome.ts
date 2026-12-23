/**
 * Data for the role homes (S-Tech, S-Company, S-Customer): my requests (the
 * list the app already uses, for prices in the right currency), the other kinds
 * of «طلباتي» that can wait for an answer (`others`: a technician's offers, a
 * transfer, a contract), and the role summary of API v2 (GET /home/technician |
 * /home/company, docs/API_V2.md §5; null on an older API → everything is derived
 * from the lists). Every source fails on its own: one failing call hides its
 * section, it never blanks the Home.
 */

import {
  homeApi,
  isCustomer,
  isServiceProvider,
  marketApi,
  useApi,
  useI18n,
  useMarketCopy,
  useSession,
  type CompanyHome,
  type Paged,
  type PartRequestSummary,
  type TechnicianHome,
  type UseApiResult,
} from '@montra/core';
import { useCallback, useEffect, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { useProStatus, type ProStatus } from '../account/useProStatus';
import { effectiveRole, useAppRole, type AppRole } from '../onboarding/role';
import { HOME_KINDS, useMyActivity, type ActivityData } from '../orders/activity';
import { describeActivity } from '../orders/describe';
import { buildMotion, type Motion } from './motion';

export interface RoleHome {
  role: AppRole;
  signedIn: boolean;
  /** Where this technician or company stands with its verification. */
  pro: ProStatus;
  /**
   * The person said OWNER (or nothing) but has a provider profile: the customer
   * Home adds «شغل قريب منك» without becoming the technician Home.
   */
  providerExtras: boolean;
  requests: UseApiResult<Paged<PartRequestSummary>>;
  /** Everything else I asked for (HOME_KINDS), as «طلباتي» loads it. */
  others: UseApiResult<ActivityData>;
  /** `requests` and `others` as one list: what waits for me, what runs. */
  motion: Motion;
  /** GET /home/technician: whoever has a service profile, and every technician (null on an older API). */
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
  const roleHydrated = useAppRole((s) => s.hydrated);
  const customer = signedIn && isCustomer(user);

  useEffect(() => {
    void useAppRole.getState().hydrate();
  }, []);

  // Signed in and out of the onboarding: the account says who this is, so the A-Welcome answer is
  // dropped and never reaches the next person who signs up on this phone.
  useFocusEffect(
    useCallback(() => {
      if (signedIn && roleHydrated) useAppRole.getState().forget();
    }, [signedIn, roleHydrated]),
  );

  const pro = useProStatus();
  const requests = useApi(() => marketApi.listMyRequests({ page: 1, limit: 10 }), [user?.id], { enabled: signedIn });
  const others = useMyActivity(HOME_KINDS, signedIn);
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const views = useMemo(
    () => (signedIn ? (others.data?.items ?? []).map((item) => ({ item, view: describeActivity(item, { t, mt, locale }) })) : []),
    [signedIn, others.data, t, mt, locale],
  );

  // declaredRole from the server decides (a pending application does not switch the Home); a guest has none.
  const role = effectiveRole(signedIn ? user : null);
  const providerExtras = customer && role === 'OWNER' && isServiceProvider(user);
  // Jobs reach a company through its service profile, exactly as they reach a technician.
  const jobs = customer && (role === 'TECHNICIAN' || providerExtras || (role === 'COMPANY' && !!user?.serviceProviderId));
  const tech = useApi((signal) => homeApi.technicianHome(signal), [user?.id, role], { enabled: jobs });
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
    pro,
    providerExtras,
    requests,
    others,
    motion: buildMotion({ needsReply: signedIn ? needsReply : [], open: signedIn ? open : [], others: views }),
    tech,
    company,
    newOffers,
    needsReply,
    open,
    refresh: async () => {
      await Promise.all([
        requests.refresh(),
        others.refresh(),
        jobs ? tech.refresh() : undefined,
        role === 'COMPANY' && customer ? company.refresh() : undefined,
        pro.refresh(),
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
