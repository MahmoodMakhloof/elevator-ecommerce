/**
 * Data for the role homes (S-Tech, S-Company, S-Customer), all from endpoints
 * the app already uses, plus the optional V2 summary (homeApi.homeSummary →
 * null until the backend ships it). Every source fails on its own: one
 * failing call hides its section, it never blanks the Home.
 */

import {
  homeApi,
  isCustomer,
  marketApi,
  useApi,
  useSession,
  verificationApi,
  type HomeSummary,
  type Paged,
  type PartRequestSummary,
  type UseApiResult,
} from '@montra/core';
import { useEffect } from 'react';
import { effectiveRole, useAppRole, type AppRole } from '../onboarding/role';

export interface RoleHome {
  role: AppRole;
  signedIn: boolean;
  /** Admin-approved PRO (technician or company). */
  verified: boolean;
  /** A verification is waiting for review. */
  pending: boolean;
  requests: UseApiResult<Paged<PartRequestSummary>>;
  summary: UseApiResult<HomeSummary | null>;
  /** Open requests that already have offers: «يحتاج ردك». */
  needsReply: PartRequestSummary[];
  open: PartRequestSummary[];
  refresh: () => Promise<void>;
}

export function useRoleHome(): RoleHome {
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const chosen = useAppRole((s) => s.chosen);
  const customer = signedIn && isCustomer(user);

  useEffect(() => {
    void useAppRole.getState().hydrate();
  }, []);

  // Only needed to know a pending application's type (the Home follows it before approval).
  const verification = useApi(() => verificationApi.myVerification(), [user?.id], { enabled: customer && !user?.proType });
  const requests = useApi(() => marketApi.listMyRequests({ page: 1, limit: 10 }), [user?.id], { enabled: signedIn });
  const summary = useApi((signal) => homeApi.homeSummary(signal), [user?.id], { enabled: signedIn });

  const latest = verification.data?.latest;
  const pending = latest?.status === 'PENDING';
  const role = effectiveRole(user, chosen, pending ? latest?.type : null);
  const items = requests.data?.items ?? [];
  const open = items.filter((r) => r.status === 'OPEN');

  return {
    role,
    signedIn,
    // `proType` is only set once an admin approved the application.
    verified: !!user?.proType,
    pending,
    requests,
    summary,
    needsReply: open.filter((r) => r.offersCount > 0),
    open,
    refresh: async () => {
      await Promise.all([requests.refresh(), summary.refresh(), customer && !user?.proType ? verification.refresh() : undefined]);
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
