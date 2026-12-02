"use client";

/**
 * Montra usage tracking for the storefront (frontend-client, incl. /provider/*) (docs/ANALYTICS.md). Same file in each
 * Next app (no shared package is deployable yet: each app builds from its own
 * folder) — only SURFACE / APP_HEADER differ. Keep the copies in sync.
 *
 *  - trackUsage(name, props): queue one catalogued event (typed names below,
 *    mirrored from backend/src/analytics/event-catalogue.ts);
 *  - <UsageTracker />: once in the root layout — app_opened + screen_view on
 *    every route change (the path only: ids become :id server-side, query and
 *    hash are never sent), plus the funnel step a route stands for (ROUTE_EVENTS).
 * Batches of ≤ 20 go to POST /analytics/events every 10 s and when the tab is
 * hidden (fetch keepalive). The session cookie identifies a signed-in user; a
 * random id in localStorage counts anonymous visitors. Never send phones,
 * e-mails, names or typed text: the server drops undeclared props anyway.
 * Opt-out: Do-Not-Track / Global Privacy Control, setUsageOptOut(true), or
 * NEXT_PUBLIC_USAGE_TRACKING=0. Never throws.
 */

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SURFACE = "WEB_CLIENT";
const APP_HEADER = "client";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
const DISABLED = process.env.NEXT_PUBLIC_USAGE_TRACKING === "0";

export type UsageEventName =
  | "app_opened"
  | "screen_view"
  | "search_performed"
  | "signin_started"
  | "market.request_form_opened"
  | "market.offer_viewed"
  | "market.request_viewed"
  | "store.product_viewed"
  | "store.cart_added"
  | "store.checkout_started"
  | "services.job_form_opened"
  | "services.provider_viewed"
  | "tenders.form_opened"
  | "tenders.viewed"
  | "used.listing_viewed"
  | "used.listing_form_opened"
  | "store.used_alternative_clicked"
  | "used.new_equivalent_clicked"
  | "deal.prompt_shown";

type Props = Record<string, string | number | boolean | undefined>;
interface QueuedEvent { name: UsageEventName; occurredAt: string; props?: Props }

const FLUSH_MS = 10_000;
const BATCH = 20;
const MAX_QUEUE = 200;
const AID_KEY = "montra.aid";
const OPT_OUT_KEY = "montra.analytics.optOut";

let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isUsageOptedOut(): boolean {
  if (DISABLED || typeof window === "undefined") return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.doNotTrack === "1" || nav.globalPrivacyControl === true) return true;
  return storage()?.getItem(OPT_OUT_KEY) === "1";
}

/** Turns tracking off (or back on) for this browser; dropping what is queued. */
export function setUsageOptOut(optOut: boolean): void {
  try {
    if (optOut) storage()?.setItem(OPT_OUT_KEY, "1");
    else storage()?.removeItem(OPT_OUT_KEY);
    if (optOut) queue = [];
  } catch {
    // best-effort
  }
}

function anonymousId(): string | undefined {
  try {
    const s = storage();
    let id = s?.getItem(AID_KEY);
    if (!id) {
      id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
      s?.setItem(AID_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

function send(events: QueuedEvent[]): void {
  try {
    void fetch(`${API_URL}/analytics/events`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json", "X-Montra-App": APP_HEADER },
      body: JSON.stringify({ surface: SURFACE, anonymousId: anonymousId(), events }),
    }).catch(() => undefined);
  } catch {
    // analytics is best-effort
  }
}

/** Sends everything queued now (also called when the tab is hidden). */
export function flushUsage(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  while (queue.length) send(queue.splice(0, BATCH));
}

function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const onHide = () => {
    if (document.visibilityState === "hidden") flushUsage();
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", flushUsage);
}

/** Queues one usage event. No-op on the server, when opted out, or on any error. */
export function trackUsage(name: UsageEventName, props?: Props): void {
  try {
    if (isUsageOptedOut()) return;
    listen();
    const clean = props ? Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)) : undefined;
    queue.push({ name, occurredAt: new Date().toISOString(), ...(clean && Object.keys(clean).length ? { props: clean as Props } : {}) });
    if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
    if (queue.length >= BATCH) flushUsage();
    else if (!timer) timer = setTimeout(flushUsage, FLUSH_MS);
  } catch {
    // best-effort
  }
}

/**
 * Funnel steps implied by this app's routes, so pages need no extra calls:
 * [pattern, event, prop that receives the first capture group].
 */
const ROUTE_EVENTS: ReadonlyArray<readonly [RegExp, UsageEventName, string?]> = [
  [/^\/market\/?$/, "market.request_form_opened"],
  [/^\/used\/new\/?$/, "used.listing_form_opened"],
  [/^\/used\/(?!new|mine|contacts|favorites|wanted|seller)([^/]+)\/?$/, "used.listing_viewed", "listingId"],
  [/^\/technicians\/request\/?$/, "services.job_form_opened"],
  [/^\/technicians\/(?!request|jobs|contracts)([^/]+)\/?$/, "services.provider_viewed", "providerId"],
  [/^\/tenders\/new\/?$/, "tenders.form_opened"],
  [/^\/(?:provider\/)?tenders\/(?!new)([^/]+)\/?$/, "tenders.viewed", "tenderId"],
  [/^\/checkout\/?$/, "store.checkout_started"],
  [/^\/(?:login|join)\/?$/, "signin_started"],
];

/** The funnel event a route stands for, if any. */
export function routeEvent(pathname: string): { name: UsageEventName; props?: Props } | null {
  for (const [re, name, prop] of ROUTE_EVENTS) {
    const m = re.exec(pathname);
    if (m) return { name, ...(prop && m[1] ? { props: { [prop]: decodeURIComponent(m[1]) } } : {}) };
  }
  return null;
}

let opened = false;

/** Mount once in the root layout: app_opened, then a screen_view per route. */
export function UsageTracker(): null {
  const pathname = usePathname();
  useEffect(() => {
    if (!opened) {
      opened = true;
      trackUsage("app_opened", { coldStart: true });
    }
  }, []);
  useEffect(() => {
    if (!pathname) return;
    trackUsage("screen_view", { screen: pathname });
    const step = routeEvent(pathname);
    if (step) trackUsage(step.name, step.props);
  }, [pathname]);
  return null;
}
