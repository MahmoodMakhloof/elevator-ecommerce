"use client";

/**
 * «بانتظار إجابتك» (GET /me/pending-answers): one shared fetch per minute for
 * every entry point (home banner, account menu, drawer, profile row), the
 * count badge, and the home banner. The inbox page is app/answers.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MessageCircleQuestion } from "lucide-react";
import { apiClient, type PendingAnswers } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useV10 } from "@/lib/i18n/v10";
import { cn } from "@/lib/utils";

const TTL_MS = 60_000;
type Snapshot = { data: PendingAnswers | null; error: boolean; loading: boolean };
let snap: Snapshot = { data: null, error: false, loading: false };
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = (next: Snapshot) => {
  snap = next;
  listeners.forEach((l) => l());
};

function refresh(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && snap.data && Date.now() - fetchedAt < TTL_MS) return Promise.resolve();
  emit({ ...snap, loading: true, error: false });
  inflight = apiClient
    .getPendingAnswers()
    .then((data) => {
      fetchedAt = Date.now();
      emit({ data, error: false, loading: false });
    })
    .catch(() => emit({ ...snap, error: true, loading: false }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const SERVER: Snapshot = { data: null, error: false, loading: false };

/** The signed-in user's pending answers (null while signed out). */
export function usePendingAnswers() {
  const signedIn = useAuthStore((s) => s.sessionState === "authenticated");
  const state = useSyncExternalStore(subscribe, () => snap, () => SERVER);
  useEffect(() => {
    if (signedIn) void refresh();
  }, [signedIn]);
  const reload = useCallback(() => refresh(true), []);
  return { ...state, signedIn, reload, total: signedIn ? state.data?.total ?? 0 : 0 };
}

/** A small count pill (nothing at zero). */
export function PendingCount({ className }: { className?: string }) {
  const { total } = usePendingAnswers();
  if (!total) return null;
  return (
    <span
      data-testid="pending-answers-count"
      className={cn("inline-grid min-w-6 place-items-center rounded-full bg-signal px-2 text-xs font-bold leading-6 text-signal-foreground tabular", className)}
    >
      {total > 99 ? "99+" : total}
    </span>
  );
}

/** Home: one quiet row when something waits for an answer (hidden at zero or on error). */
export function PendingAnswersBanner({ className }: { className?: string }) {
  const c = useV10();
  const { total } = usePendingAnswers();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !total) return null;
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  return (
    <Link
      href="/answers"
      data-testid="pending-answers-banner"
      className={cn("focus-ring press v2-rise flex min-h-16 items-center gap-3 rounded-lg bg-card px-4 py-3 shadow-1", className)}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-signal-soft text-signal-soft-foreground">
        <MessageCircleQuestion className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold">{c.answers.entry}</span>
        <span className="truncate text-[13px] text-muted-foreground">{c.answers.entrySub(total)}</span>
      </span>
      <PendingCount />
      <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
    </Link>
  );
}
