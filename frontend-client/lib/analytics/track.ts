"use client";

import type { ConversionEvent } from "./config";

type EventParams = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Fire a conversion event to GA4 (directly and via the GTM dataLayer).
 *
 * Silently no-ops when analytics is not loaded — which is the normal case in
 * development and before the GA4 id is configured — so call sites never need
 * to guard. Never throws: a measurement failure must not break a checkout.
 */
export function trackEvent(event: ConversionEvent, params: EventParams = {}): void {
  if (typeof window === "undefined") return;
  try {
    // Strip undefined so GA4 does not record empty parameters.
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined),
    );
    window.gtag?.("event", event, clean);
    window.dataLayer?.push({ event, ...clean });
  } catch {
    // Analytics is best-effort. Swallow.
  }
}
