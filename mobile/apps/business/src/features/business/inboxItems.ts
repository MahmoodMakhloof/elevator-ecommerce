/**
 * «الصندوق» rows: one shape over the server's unified inbox (GET /business/inbox:
 * part orders, quote requests, cabin orders, supply tenders) plus two sources the
 * app adds itself — returns on my orders (GET /returns/trader) and unpaid dues
 * invoices (GET /trader/commissions/position) — and the one thing each row asks
 * of the user («سعّر»، «اقبل»، «اشحن»، «رد»، «ارفع إيصال»…).
 */

import type { Href } from 'expo-router';
import type { businessApi, cabinApi, traderApi } from '@montra/core';
import { primaryAction } from '../trader/orders/orderLogic';

export type InboxKind = businessApi.InboxKind | 'RETURN' | 'INVOICE';
export type InboxBucket = businessApi.InboxBucket;
export type InboxAction = 'price' | 'accept' | 'ship' | 'confirmDelivery' | 'updateStatus' | 'reply' | 'confirmReceipt' | 'uploadReceipt';

/** Kinds the server lists; RETURN and INVOICE are fetched by the app. */
export const SERVER_KINDS: readonly InboxKind[] = ['PART_REQUEST', 'PART_ORDER', 'CABIN_ORDER', 'TENDER'];
export const isServerKind = (k: InboxKind): k is businessApi.InboxKind => SERVER_KINDS.includes(k);

export interface InboxRow {
  id: string;
  kind: InboxKind;
  sourceId: string;
  /** Server title; for returns the order number, for invoices the invoice number (the screen words them). */
  title: string;
  /** Order / tender number (returns: the customer's reason) when there is one. */
  reference: string | null;
  bucket: InboxBucket;
  createdAt: string;
  deadline: string | null;
  action: InboxAction | null;
  /** Invoices only: the amount to pay, in the platform's currency. */
  amount?: number;
  currency?: string;
  /** Store orders: what was ordered (null on an older API or when the item was removed). */
  preview?: businessApi.InboxItem['preview'];
}

function serverAction(item: businessApi.InboxItem): InboxAction | null {
  switch (item.kind) {
    case 'PART_REQUEST':
      return item.bucket === 'NEW' ? 'price' : null;
    case 'PART_ORDER': {
      const next = primaryAction(item.status);
      return next === 'ship' ? 'ship' : next === 'deliver' ? 'confirmDelivery' : null;
    }
    case 'CABIN_ORDER':
      // NEW = an offer waiting for accept/decline; ACTIVE = my order, status moves by my hand.
      if (item.bucket === 'NEW') return 'accept';
      if (item.bucket !== 'ACTIVE') return null;
      if (item.status === 'PROCESSING') return 'ship';
      if (item.status === 'SHIPPED') return 'confirmDelivery';
      return 'updateStatus';
    case 'TENDER':
      return item.status === 'OPEN' ? 'price' : null;
    default:
      return null;
  }
}

export function serverRow(item: businessApi.InboxItem): InboxRow {
  return {
    id: item.id,
    kind: item.kind,
    sourceId: item.sourceId,
    title: item.title,
    reference: item.reference,
    bucket: item.bucket,
    createdAt: item.createdAt,
    deadline: item.deadline,
    action: serverAction(item),
    preview: item.preview ?? null,
  };
}

// ---- returns (same buckets as the server's vocabulary) ----

const RETURN_BUCKET: Record<traderApi.ReturnStatus, InboxBucket> = {
  REQUESTED: 'NEW',
  UNDER_REVIEW: 'NEW',
  APPROVED: 'ACTIVE',
  PROCESSING: 'ACTIVE',
  COMPLETED: 'DONE',
  REJECTED: 'CLOSED',
  CANCELLED: 'CLOSED',
};

/** The return statuses that fall in a bucket (undefined = every status). */
export function returnStatusesFor(bucket: InboxBucket | null): traderApi.ReturnStatus[] | undefined {
  if (!bucket) return undefined;
  return (Object.keys(RETURN_BUCKET) as traderApi.ReturnStatus[]).filter((s) => RETURN_BUCKET[s] === bucket);
}

export const RETURN_NEEDS_REPLY = returnStatusesFor('NEW') as traderApi.ReturnStatus[];

export function returnRow(r: traderApi.TraderReturn): InboxRow {
  const status = r.status;
  return {
    id: `RETURN:${r.id}`,
    kind: 'RETURN',
    sourceId: r.id,
    // The screen words it «مرتجع على الطلب …»; the reason is the subtitle.
    title: r.order?.orderNumber ?? r.returnNumber,
    reference: r.reason || null,
    bucket: RETURN_BUCKET[status] ?? 'CLOSED',
    createdAt: r.requestedAt,
    deadline: null,
    action: status === 'REQUESTED' || status === 'UNDER_REVIEW' ? 'reply' : status === 'APPROVED' ? 'confirmReceipt' : null,
  };
}

// ---- unpaid dues invoices (always «waiting for you») ----

export function invoiceRow(inv: cabinApi.UnpaidInvoice, currency: string): InboxRow {
  return {
    id: `INVOICE:${inv.id}`,
    kind: 'INVOICE',
    sourceId: inv.id,
    title: inv.number,
    reference: null,
    bucket: 'NEW',
    createdAt: inv.dueDate ?? '',
    deadline: inv.dueDate,
    action: 'uploadReceipt',
    amount: inv.amount,
    currency,
  };
}

const time = (iso: string) => {
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Newest first, with unpaid invoices pinned on top (money due blocks new work).
 * The server list is paged: app-side rows older than the last loaded server row
 * wait until that page is loaded (or the list is complete), so the order never jumps.
 */
export function mergeRows(server: InboxRow[], extra: InboxRow[], serverComplete: boolean): InboxRow[] {
  const invoices = extra.filter((r) => r.kind === 'INVOICE');
  const rest = extra.filter((r) => r.kind !== 'INVOICE');
  const oldest = server.length ? time(server[server.length - 1].createdAt) : null;
  const visible = serverComplete || oldest === null ? rest : rest.filter((r) => time(r.createdAt) >= oldest);
  const sorted = [...server, ...visible].sort((a, b) => time(b.createdAt) - time(a.createdAt) || a.id.localeCompare(b.id));
  return [...invoices, ...sorted];
}

/** Each row opens its own existing detail screen. */
export function rowHref(row: InboxRow): Href {
  const detail = (pathname: string) => ({ pathname, params: { id: row.sourceId } }) as Href;
  switch (row.kind) {
    case 'PART_ORDER':
      return detail('/trader/orders/[id]');
    case 'PART_REQUEST':
      return detail('/trader/request/[id]');
    case 'CABIN_ORDER':
      return detail('/factory/cabin-orders/[id]');
    case 'TENDER':
      return detail('/tenders/[id]');
    case 'RETURN':
      return detail('/trader/returns/[id]');
    case 'INVOICE':
      return detail('/account/invoices/[id]');
  }
}

/** The full list behind a type filter (search, history, every status). */
export const FULL_LIST: Record<InboxKind, Href> = {
  PART_REQUEST: '/trader/market' as Href,
  PART_ORDER: '/trader/orders' as Href,
  RETURN: '/trader/returns' as Href,
  TENDER: '/tenders' as Href,
  CABIN_ORDER: '/factory/cabin-orders' as Href,
  INVOICE: '/account/settlements' as Href,
};
