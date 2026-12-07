/**
 * Support tickets about one record (v10 buyer #8): pages that offer «تحتاج
 * مساعدة؟» open /support/new with the record's ref, and the ticket is sent
 * with `ref {type,id}` (backend support/ticket-ref.ts checks it is mine).
 */

import { router } from 'expo-router';
import { Card, ListItem, useI18n, type TicketRefType } from '@montra/core';

export const TICKET_REF_TYPES: readonly TicketRefType[] = ['ORDER', 'PART_REQUEST', 'JOB', 'TENDER', 'CABIN_ORDER'];

/** The ticket topic that fits the record (prefilled, still changeable). */
export const REF_CATEGORY: Record<TicketRefType, 'orders' | 'cabin' | 'other'> = {
  ORDER: 'orders',
  PART_REQUEST: 'other',
  JOB: 'other',
  TENDER: 'other',
  CABIN_ORDER: 'cabin',
};

export function isTicketRefType(v: unknown): v is TicketRefType {
  return typeof v === 'string' && (TICKET_REF_TYPES as readonly string[]).includes(v);
}

/** Opens a new ticket about this record; `label` is what the form shows («الطلب 1234»). */
export function openSupportAbout(type: TicketRefType, id: string, label: string) {
  router.push({ pathname: '/support/new', params: { refType: type, refId: id, refLabel: label } });
}

/** «تحتاج مساعدة بخصوص هذا؟» row for a detail page. */
export function SupportAboutRow({ type, id, label }: { type: TicketRefType; id: string; label: string }) {
  const { t } = useI18n();
  return (
    <Card padded={false}>
      <ListItem
        leading="help-circle-outline"
        title={t('buyer.support.rowTitle')}
        subtitle={t('buyer.support.rowSub')}
        onPress={() => openSupportAbout(type, id, label)}
      />
    </Card>
  );
}
