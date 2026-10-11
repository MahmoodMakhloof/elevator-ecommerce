"use client";

import { CONVERSION_EVENTS } from "./config";
import { trackEvent } from "./track";

/** The order fields a payment milestone is read from (no customer data). */
export interface MilestoneOrder {
  id: string;
  orderNumber?: string;
  status?: string;
  paymentStatus?: string;
  depositStatus?: string;
  depositPercent?: number | string | null;
  depositAmount?: number | string | null;
  total?: number | string | null;
}

export type PaymentMilestone = "deposit_received" | "purchase";

/**
 * Which money milestones an order has reached, as the platform records them:
 *  - purchase: the order is paid in full (a full transfer confirmed, or a
 *    deposit order whose balance was collected on delivery);
 *  - deposit_received: a partial deposit was confirmed, the rest is still due.
 * A cancelled order reaches neither, and a waived deposit moved no money.
 */
export function reachedMilestones(order: MilestoneOrder): PaymentMilestone[] {
  if (!order || order.status === "CANCELLED") return [];
  const out: PaymentMilestone[] = [];
  const partial = Number(order.depositPercent ?? 0) < 1;
  if (partial && order.depositStatus === "CONFIRMED") out.push("deposit_received");
  if (order.paymentStatus === "PAID") out.push("purchase");
  return out;
}

const storageKey = (orderId: string, m: PaymentMilestone) => `montra:ga:${orderId}:${m}`;

/**
 * Report each milestone once per browser. GA4 also de-duplicates `purchase`
 * by transaction_id, so a second device reporting it is not double-counted.
 * Never throws and never blocks the page: analytics is best-effort.
 */
export function trackPaymentMilestones(
  order: MilestoneOrder,
  storage: Pick<Storage, "getItem" | "setItem"> | null = safeLocalStorage(),
  track: typeof trackEvent = trackEvent,
): PaymentMilestone[] {
  const sent: PaymentMilestone[] = [];
  try {
    for (const m of reachedMilestones(order)) {
      const key = storageKey(order.id, m);
      if (storage?.getItem(key)) continue;
      const total = Number(order.total) || undefined;
      if (m === "purchase") {
        track(CONVERSION_EVENTS.purchase, {
          transaction_id: order.orderNumber || order.id,
          currency: "EGP",
          value: total,
        });
      } else {
        track(CONVERSION_EVENTS.depositReceived, {
          transaction_id: order.orderNumber || order.id,
          currency: "EGP",
          value: Number(order.depositAmount) || undefined,
        });
      }
      storage?.setItem(key, "1");
      sent.push(m);
    }
  } catch {
    // best-effort
  }
  return sent;
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
