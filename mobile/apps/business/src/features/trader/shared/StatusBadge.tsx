import { Badge, useI18n, type BadgeTone } from '@montra/core';

export type StatusKind = 'subOrder' | 'listing' | 'projectOrder' | 'project' | 'return' | 'itemRequest';

/**
 * One colour language for every status pill: green = done, blue = needs you /
 * in progress, amber = waiting on someone or held, red = failed or closed badly.
 */
const TONES: Record<StatusKind, Record<string, BadgeTone>> = {
  subOrder: {
    ASSIGNED: 'electric',
    ACCEPTED: 'electric',
    RE_SCHEDULED: 'electric',
    SHIPPED: 'primary',
    DELIVERED: 'success',
    CASH_RECEIVED: 'success',
    DELIVERY_FAILED: 'warning',
    REJECTED: 'danger',
    CANCELLED: 'danger',
  },
  listing: { ACTIVE: 'success', INACTIVE: 'neutral', PENDING_REVIEW: 'warning' },
  projectOrder: { PENDING: 'electric', CONFIRMED: 'primary', PROCESSING: 'primary', SHIPPED: 'primary', DELIVERED: 'success', CANCELLED: 'danger' },
  project: { ORDERED: 'success', CANCELLED: 'danger', QUOTED: 'primary' },
  return: {
    REQUESTED: 'electric',
    UNDER_REVIEW: 'electric',
    APPROVED: 'primary',
    PROCESSING: 'warning',
    COMPLETED: 'success',
    REJECTED: 'danger',
    CANCELLED: 'neutral',
  },
  itemRequest: { PENDING: 'warning', APPROVED: 'success', MERGED: 'primary', REJECTED: 'danger', CANCELLED: 'neutral' },
};

export function statusLabel(t: (k: string) => string, kind: StatusKind, status: string): string {
  const key = `trader.status.${kind}.${status}`;
  const text = t(key);
  return text === key ? t('trader.status.unknown') : text;
}

export function StatusBadge({ kind, status }: { kind: StatusKind; status: string }) {
  const { t } = useI18n();
  return <Badge label={statusLabel(t, kind, status)} tone={TONES[kind][status] ?? 'neutral'} />;
}
