/**
 * The ONE helper domain code uses to record a usage event:
 *
 *   track('market.offer_sent', { userId, countryCode, props: { requestId, offerId } });
 *
 * Fire-and-forget: never awaits, never throws, never breaks the request.
 * AnalyticsService registers the sink at startup; before that (unit tests,
 * scripts) every call is a no-op, so domain specs need no mock.
 * Call it AFTER the domain write succeeded (not inside a transaction that may
 * still roll back). Names and props are checked against event-catalogue.ts.
 */

import type { ServerEventName } from './event-catalogue';

export interface ServerEventInput {
  userId?: string | null;
  countryCode?: string | null;
  props?: Record<string, unknown>;
}

type Sink = (name: ServerEventName, input: ServerEventInput) => void;

let sink: Sink | null = null;

export function setAnalyticsSink(fn: Sink | null): void {
  sink = fn;
}

export function track(name: ServerEventName, input: ServerEventInput = {}): void {
  if (!sink) return;
  try {
    sink(name, input);
  } catch {
    // Analytics is best-effort; a failure here must never reach the caller.
  }
}
