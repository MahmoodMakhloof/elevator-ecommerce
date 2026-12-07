/**
 * How one «الصندوق» row reads in the dense InboxRow pattern (S-Trader): title,
 * muted meta line, the action tag, who is asking, whether it is new (amber side
 * bar) and the thumbnail. Quote-request rows are enriched with the open-market
 * inbox (GET /trader/market/requests: photo, place, quantity, requester type,
 * seen flag, my price) when it is loaded; without it they still render from the
 * unified inbox. Pure: unit-tested in inboxView.spec.ts.
 */

import type { IconName, InboxItem as MarketInboxItem, Locale, TFunction } from '@montra/core';
import type { InboxKind, InboxRow } from './inboxItems';

export type RowTone = 'new' | 'active' | 'done' | 'closed';

export interface RowView {
  title: string;
  meta: string | null;
  tag: string | null;
  tone: RowTone;
  who: string | null;
  fresh: boolean;
  image: string | null;
  icon: IconName;
}

export const KIND_ICON: Record<InboxKind, IconName> = {
  PART_REQUEST: 'cube-outline',
  PART_ORDER: 'bag-handle-outline',
  RETURN: 'return-down-back-outline',
  CABIN_ORDER: 'albums-outline',
  TENDER: 'document-text-outline',
  INVOICE: 'receipt-outline',
};

const BUCKET_TONE: Record<InboxRow['bucket'], RowTone> = { NEW: 'new', ACTIVE: 'active', DONE: 'done', CLOSED: 'closed' };

/** «فني PRO» / «شركة» / «عميل» from the requester's verified type (never a name). */
export function whoLabel(proType: string | null | undefined, t: TFunction): string {
  if (proType === 'TECHNICIAN') return t('business.inbox.who.technician');
  if (proType === 'COMPANY') return t('business.inbox.who.company');
  return t('business.inbox.who.customer');
}

export interface ViewDeps {
  t: TFunction;
  locale: Locale;
  /** placeLabel / formatDate injected so this file stays free of RN imports. */
  place: (m: MarketInboxItem) => string;
  date: (iso: string, withTime: boolean) => string;
}

export function rowView(row: InboxRow, market: MarketInboxItem | undefined, d: ViewDeps): RowView {
  const { t } = d;
  const tone = BUCKET_TONE[row.bucket];
  const actionTag = row.action ? t(`business.inbox.tags.${row.action}`) : null;
  const statusTag = t(`business.inbox.buckets.${row.bucket}`);
  const base: RowView = {
    title: row.title,
    meta: null,
    tag: actionTag ?? statusTag,
    // An action needed now reads as «new» (ink tag); otherwise the bucket's tone.
    tone: actionTag && row.bucket === 'NEW' ? 'new' : tone,
    who: null,
    fresh: row.bucket === 'NEW' && row.kind !== 'INVOICE',
    image: null,
    icon: KIND_ICON[row.kind],
  };

  switch (row.kind) {
    case 'PART_REQUEST': {
      if (!market) return { ...base, meta: row.reference };
      const lines = market.lineCount ?? 1;
      const qty = lines > 1 ? t('business.inbox.lines', { count: lines }) : t('business.inbox.pieces', { count: market.quantity });
      const mine = market.myOffer?.status === 'ACTIVE';
      return {
        ...base,
        meta: [
          d.place(market),
          qty,
          lines > 1 ? null : market.brand,
          // v11: «ضمن طلب من N قطع».
          market.batchId && (market.batchSize ?? 0) > 1 ? t('trader.batch.chip', { count: market.batchSize ?? 0 }) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        who: whoLabel(market.requester?.proType, t),
        // Amber only while the trader has not opened it yet.
        fresh: row.bucket === 'NEW' && !market.seen,
        image: market.images?.[0] ?? null,
        tag: mine ? t('business.inbox.tags.offerSent') : base.tag,
        tone: mine ? 'active' : base.tone,
      };
    }
    case 'PART_ORDER':
      return { ...base, title: t('business.inbox.orderTitle', { number: row.reference ?? row.title }), meta: t('business.inbox.kinds.PART_ORDER') };
    case 'CABIN_ORDER':
      return {
        ...base,
        title: t('business.inbox.cabinTitle', { number: row.reference ?? row.title }),
        meta: row.deadline && row.bucket === 'NEW' ? t('business.inbox.respondBy', { date: d.date(row.deadline, true) }) : t('business.inbox.kinds.CABIN_ORDER'),
      };
    case 'TENDER':
      return {
        ...base,
        meta: row.deadline ? t('business.inbox.closesOn', { date: d.date(row.deadline, false) }) : row.reference,
      };
    case 'RETURN':
      return { ...base, title: t('business.inbox.returnTitle', { number: row.title }), meta: row.reference };
    case 'INVOICE':
      return {
        ...base,
        title: t('business.inbox.invoiceTitle', { number: row.title }),
        meta: row.deadline ? t('business.inbox.dueDate', { date: d.date(row.deadline, false) }) : null,
        tone: 'new',
      };
  }
}
