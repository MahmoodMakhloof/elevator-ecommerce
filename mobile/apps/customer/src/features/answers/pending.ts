/**
 * «بانتظار إجابتك» (v10 buyer #4): GET /me/pending-answers, shared by the Home
 * banner, the Account row badge and the inbox screen. Loaded once per account
 * and refreshed when those screens gain focus (answering happens elsewhere).
 */

import { useCallback } from 'react';
import { create } from 'zustand';
import { useFocusEffect, type Href } from 'expo-router';
import { onBeforeSignOut, pendingAnswersApi, useSession, type PendingAnswer, type PendingAnswers, type PendingAnswerType } from '@montra/core';

interface PendingState {
  userId: string | null;
  data: PendingAnswers | null;
  loading: boolean;
  error: unknown;
  load: (userId: string) => Promise<void>;
  reset: () => void;
}

export const usePendingAnswersStore = create<PendingState>()((set, get) => ({
  userId: null,
  data: null,
  loading: false,
  error: null,
  load: async (userId) => {
    if (get().loading && get().userId === userId) return;
    set({ userId, loading: true, error: null, ...(get().userId === userId ? {} : { data: null }) });
    try {
      const data = await pendingAnswersApi.list();
      if (get().userId === userId) set({ data, loading: false });
    } catch (error) {
      if (get().userId === userId) set({ error, loading: false });
    }
  },
  reset: () => set({ userId: null, data: null, loading: false, error: null }),
}));

onBeforeSignOut(() => usePendingAnswersStore.getState().reset());

/** Loads (and reloads on focus) the signed-in user's pending answers. */
export function usePendingAnswers() {
  const userId = useSession((s) => (s.status === 'signedIn' ? s.user?.id ?? null : null));
  const state = usePendingAnswersStore();
  useFocusEffect(
    useCallback(() => {
      if (userId) void usePendingAnswersStore.getState().load(userId);
    }, [userId]),
  );
  const mine = !!userId && state.userId === userId;
  return {
    signedIn: !!userId,
    data: mine ? state.data : null,
    total: mine ? state.data?.total ?? 0 : 0,
    loading: mine ? state.loading : !!userId,
    error: mine ? state.error : null,
    reload: () => (userId ? usePendingAnswersStore.getState().load(userId) : Promise.resolve()),
  };
}

export const DEAL_TYPES: readonly PendingAnswerType[] = ['MARKET_DEAL', 'JOB_DEAL', 'PROFILE_DEAL', 'USED_DEAL'];

/** Where each question is answered in this app. */
export function answerHref(a: PendingAnswer): Href {
  const ctx = a.context ?? {};
  switch (a.type) {
    case 'MARKET_DEAL':
      return { pathname: '/request/[id]', params: { id: a.id, deal: '1' } };
    case 'JOB_DEAL':
      return { pathname: '/technicians/jobs/[id]', params: { id: a.id } };
    case 'PROFILE_DEAL':
      return ctx.providerId ? { pathname: '/technicians/[id]', params: { id: ctx.providerId } } : '/technicians';
    case 'USED_DEAL':
      return '/used/contacts';
    case 'RATE_TRADER':
      return ctx.requestId ? { pathname: '/request/[id]', params: { id: ctx.requestId, rate: a.id } } : '/requests';
    case 'RATE_PROVIDER':
      return ctx.jobId
        ? { pathname: '/technicians/jobs/[id]', params: { id: ctx.jobId } }
        : ctx.providerId
          ? { pathname: '/technicians/[id]', params: { id: ctx.providerId, rate: '1' } }
          : '/technicians';
    case 'RATE_TENDER':
      return { pathname: '/tender/[id]', params: { id: a.id } };
    default:
      return '/notifications';
  }
}
