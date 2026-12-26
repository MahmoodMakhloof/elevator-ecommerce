"use client";

import type { Item } from "@/lib/types";
import { CONVERSION_EVENTS, type ConversionEvent } from "./config";
import { trackUsage } from "./usage";

/** GA4 e-commerce item — the shape GA's product reports aggregate on. */
export interface GaItem {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_brand?: string;
  price?: number;
  quantity?: number;
}

type EventParams = Record<string, string | number | boolean | GaItem[] | undefined>;

/**
 * Map a catalogue item to a GA4 item. Arabic names, because that is what
 * shoppers see; price is omitted when unpriced so GA does not average in zeros.
 */
export function toGaItem(item: Item, quantity = 1, price?: number): GaItem {
  const p = price || item.finalPrice || 0;
  return {
    item_id: item.id,
    item_name: item.nameAr || item.name,
    item_category: item.category?.nameAr || item.category?.name,
    item_brand: item.brand || undefined,
    price: p > 0 ? p : undefined,
    quantity,
  };
}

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
    // Montra's own usage tracking (docs/ANALYTICS.md): the store funnel steps.
    const item = Array.isArray(params.items) ? (params.items as GaItem[])[0] : undefined;
    if (event === "view_item" && item) trackUsage("store.product_viewed", { itemId: item.item_id });
    if (event === "add_to_cart" && item) trackUsage("store.cart_added", { itemId: item.item_id, quantity: item.quantity });
  } catch {
    // Analytics is best-effort. Swallow.
  }
}

/** What was asked for: a part, several, a technician, a cabin, a project's materials, a tender, a contact, or to join as a trader. */
export type LeadType = "part" | "parts" | "technician" | "service" | "cabin" | "project" | "tender" | "contact" | "partner";

/** A request that was really sent (after the server took it): the one number a page or a channel is judged by. */
export const trackLead = (leadType: LeadType): void => trackEvent(CONVERSION_EVENTS.generateLead, { lead_type: leadType });
