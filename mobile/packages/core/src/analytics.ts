/**
 * OWNER: reorg phase 1 / workstream 1B (usage tracking). Docs: docs/ANALYTICS.md.
 *
 * Usage tracking for both apps, batched to POST /analytics/events:
 *  - configureUsage({ surface }) once in each root _layout.tsx (module scope);
 *  - useUsageTracking() in the root AppShell: app_opened, a screen_view per
 *    route change, and the funnel step a route stands for (ROUTE_EVENTS);
 *  - trackUsage(name, props) for anything else (typed names mirror
 *    backend/src/analytics/event-catalogue.ts; the server drops undeclared props).
 *
 * Batches of ≤ 20 every 15 s and when the app goes to the background. Offline:
 * a failed batch is kept in SecureStore (capped at 40 compact events, so the
 * value stays small) and retried on the next flush / launch; events older than
 * 7 days are refused by the server anyway. A signed-in user is identified by
 * the session token; a random per-install id counts anonymous use. Never send
 * phones, e-mails, names or typed text. Opt-out: setUsageOptOut(true) or
 * EXPO_PUBLIC_USAGE_TRACKING=0. Never throws.
 */

import { useEffect } from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { request } from './api/http';
import { getItem, getJson, setItem, setJson } from './storage';

export type UsageSurface = 'CUSTOMER_APP' | 'BUSINESS_APP';

export type UsageEventName =
  | 'app_opened'
  | 'screen_view'
  | 'search_performed'
  | 'signin_started'
  | 'market.request_form_opened'
  | 'market.offer_viewed'
  | 'market.request_viewed'
  | 'store.product_viewed'
  | 'store.cart_added'
  | 'store.checkout_started'
  | 'services.job_form_opened'
  | 'services.provider_viewed'
  | 'tenders.form_opened'
  | 'tenders.viewed'
  | 'used.listing_viewed'
  | 'used.listing_form_opened'
  | 'store.used_alternative_clicked'
  | 'used.new_equivalent_clicked'
  | 'deal.prompt_shown';

export type UsageProps = Record<string, string | number | boolean | undefined>;

interface QueuedEvent {
  name: UsageEventName;
  occurredAt: string;
  props?: UsageProps;
}

const KEYS = {
  queue: 'montra.analytics.queue',
  anonymousId: 'montra.analytics.aid',
  optOut: 'montra.analytics.optOut',
} as const;

const FLUSH_MS = 15_000;
const BATCH = 20;
const MAX_MEMORY = 200;
/** Persisted offline queue: SecureStore values must stay small. */
const MAX_PERSISTED = 40;
const DISABLED = process.env.EXPO_PUBLIC_USAGE_TRACKING === '0';

const state = {
  surface: null as UsageSurface | null,
  queue: [] as QueuedEvent[],
  anonymousId: null as string | null,
  optedOut: false,
  restored: false,
  sending: false,
  timer: null as ReturnType<typeof setTimeout> | null,
};

/** Call once at module scope in each app's root layout. */
export function configureUsage(opts: { surface: UsageSurface }): void {
  state.surface = opts.surface;
  void restore();
}

async function restore(): Promise<void> {
  if (state.restored) return;
  state.restored = true;
  try {
    state.optedOut = (await getItem(KEYS.optOut)) === '1';
    let aid = await getItem(KEYS.anonymousId);
    if (!aid) {
      aid = randomId();
      await setItem(KEYS.anonymousId, aid);
    }
    state.anonymousId = aid;
    const saved = (await getJson<QueuedEvent[]>(KEYS.queue)) ?? [];
    if (saved.length) {
      state.queue = [...saved, ...state.queue].slice(-MAX_MEMORY);
      await setItem(KEYS.queue, null);
      schedule();
    }
  } catch {
    // best-effort
  }
}

function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const uuid = c?.randomUUID?.();
  if (uuid) return uuid.replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

/** Turns tracking off (or back on) on this device; queued events are dropped. */
export async function setUsageOptOut(optOut: boolean): Promise<void> {
  state.optedOut = optOut;
  if (optOut) {
    state.queue = [];
    await setItem(KEYS.queue, null);
  }
  await setItem(KEYS.optOut, optOut ? '1' : null);
}

export function isUsageOptedOut(): boolean {
  return DISABLED || state.optedOut;
}

function schedule(): void {
  if (!state.timer) state.timer = setTimeout(() => void flushUsage(), FLUSH_MS);
}

/** Queues one usage event. No-op when opted out or before configureUsage. */
export function trackUsage(name: UsageEventName, props?: UsageProps): void {
  try {
    if (isUsageOptedOut() || !state.surface) return;
    const clean = props ? Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)) : undefined;
    state.queue.push({ name, occurredAt: new Date().toISOString(), ...(clean && Object.keys(clean).length ? { props: clean as UsageProps } : {}) });
    if (state.queue.length > MAX_MEMORY) state.queue.splice(0, state.queue.length - MAX_MEMORY);
    if (state.queue.length >= BATCH) void flushUsage();
    else schedule();
  } catch {
    // best-effort
  }
}

/** Sends the queue now; on failure the unsent events are kept (offline queue). */
export async function flushUsage(): Promise<void> {
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  if (state.sending || !state.queue.length || !state.surface || isUsageOptedOut()) return;
  state.sending = true;
  try {
    while (state.queue.length) {
      const batch = state.queue.slice(0, BATCH);
      try {
        await request('/analytics/events', {
          method: 'POST',
          body: { surface: state.surface, anonymousId: state.anonymousId ?? undefined, events: batch },
          timeoutMs: 10_000,
        });
      } catch (err) {
        // 4xx other than throttling: the batch is invalid; drop it rather than retry forever.
        const status = (err as { status?: number })?.status ?? 0;
        if (status === 0 || status === 429 || status >= 500) {
          await setJson(KEYS.queue, state.queue.slice(-MAX_PERSISTED)).catch(() => undefined);
          return;
        }
      }
      state.queue.splice(0, batch.length);
    }
    await setItem(KEYS.queue, null);
  } catch {
    // best-effort
  } finally {
    state.sending = false;
  }
}

/** Funnel steps implied by app routes (paths as expo-router reports them). */
const ROUTE_EVENTS: ReadonlyArray<readonly [RegExp, UsageEventName, string?]> = [
  // customer app
  [/^\/request\/new\/?$/, 'market.request_form_opened'],
  [/^\/request\/offer\/([^/]+)\/?$/, 'market.offer_viewed', 'offerId'],
  [/^\/shop\/item\/([^/]+)\/?$/, 'store.product_viewed', 'itemId'],
  [/^\/shop\/checkout\/?$/, 'store.checkout_started'],
  [/^\/technicians\/request\/?$/, 'services.job_form_opened'],
  [/^\/technicians\/(?!request|jobs|contracts|index)([^/]+)\/?$/, 'services.provider_viewed', 'providerId'],
  [/^\/tender\/new\/?$/, 'tenders.form_opened'],
  [/^\/tenders?\/(?!new|index)([^/]+)\/?$/, 'tenders.viewed', 'tenderId'],
  [/^\/used\/new\/?$/, 'used.listing_form_opened'],
  [/^\/used\/(?!new|mine|contacts|favorites|wanted|seller|index)([^/]+)\/?$/, 'used.listing_viewed', 'listingId'],
  [/^\/sign-in\/?$/, 'signin_started'],
  // business app
  [/^\/trader\/request\/([^/]+)\/?$/, 'market.request_viewed', 'requestId'],
];

/** The funnel event a route stands for, if any. */
export function usageRouteEvent(pathname: string): { name: UsageEventName; props?: UsageProps } | null {
  for (const [re, name, prop] of ROUTE_EVENTS) {
    const m = re.exec(pathname);
    if (m) return { name, ...(prop && m[1] ? { props: { [prop]: decodeURIComponent(m[1]) } } : {}) };
  }
  return null;
}

/** A path safe to send: id-like or long segments become :id (the server re-checks). */
export function usageScreenName(pathname: string): string {
  return pathname
    .split(/[?#]/)[0]
    .split('/')
    .map((seg) => (seg.length >= 24 || /\d{3,}/.test(seg) || /^[A-Za-z]{1,4}-(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{3,}$/.test(seg) ? ':id' : seg))
    .join('/');
}

let opened = false;

/** Root AppShell only: app_opened, screen views, funnel steps, flush on background. */
export function useUsageTracking(): void {
  const pathname = usePathname();
  useEffect(() => {
    if (!opened) {
      opened = true;
      trackUsage('app_opened', { coldStart: true });
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') void flushUsage();
      else if (s === 'active') trackUsage('app_opened', { coldStart: false });
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!pathname) return;
    trackUsage('screen_view', { screen: usageScreenName(pathname) });
    const step = usageRouteEvent(pathname);
    if (step) trackUsage(step.name, step.props);
  }, [pathname]);
}
