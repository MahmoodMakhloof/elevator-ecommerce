/**
 * Status → badge tone for every lifecycle this feature shows. Labels live in
 * the i18n catalog under `projects.status.<kind>.<STATUS>`; keeping the tone
 * map here means the list cards and detail headers never disagree.
 */
import type { BadgeTone } from '@montra/core';

export type StatusKind =
  | 'project'
  | 'order'
  | 'quote'
  | 'projectQuote'
  | 'service'
  | 'deposit'
  | 'maintenance'
  | 'invoice'
  | 'visit';

const SUCCESS = new Set(['ORDERED', 'DELIVERED', 'ACCEPTED', 'COMPLETED', 'PAID', 'CONFIRMED', 'SETTLED', 'ACTIVE', 'DONE']);
const DANGER = new Set(['CANCELLED', 'DECLINED', 'REJECTED', 'FORFEITED', 'DELIVERY_FAILED', 'MISSED', 'VOID', 'EXPIRED']);
const WARNING = new Set(['PENDING', 'PENDING_PAYMENT', 'RECEIPT_SUBMITTED', 'UNPAID', 'NEW', 'PAUSED']);
const ELECTRIC = new Set(['QUOTED', 'PUBLISHED']);

export function statusTone(status: string): BadgeTone {
  if (SUCCESS.has(status)) return 'success';
  if (DANGER.has(status)) return 'danger';
  if (WARNING.has(status)) return 'warning';
  if (ELECTRIC.has(status)) return 'electric';
  return 'primary';
}

/** i18n key for a status; unknown values fall back to the raw code via t()'s key echo. */
export function statusKey(kind: StatusKind, status: string): string {
  return `projects.status.${kind}.${status}`;
}

/** Short human reference for a project id (the web shows the same "PRJ-XXXXXX"). */
export function projectRef(id: string): string {
  return `PRJ-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}
