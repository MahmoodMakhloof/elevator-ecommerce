/**
 * How one «الصندوق» row reads: title, what is asked of the user, the muted facts after it,
 * whether it is new, and the picture. Quote-request rows are enriched with the open-market
 * inbox (GET /trader/market/requests: photo, place, quantity, requester type, seen flag, my
 * price) when it is loaded, store orders with the inbox's own `preview` (what was ordered);
 * without them the rows still render from the unified inbox. Pure (no RN imports).
 */

import type { IconName, InboxItem as MarketInboxItem, Locale, TFunction } from '@montra/core';
import type { InboxKind, InboxRow } from './inboxItems';

export interface RowView {
  title: string;
  /** What is asked («جهّز للشحن») or done («أرسلت عرضك»); null when the row's button says it. */
  ask: string | null;
  /** Muted facts, most useful first; the time is added by the screen. */
  facts: string[];
  /** The same for the first card, which has room: «قطعة واحدة · القاهرة · فني PRO». */
  cardFacts: string[];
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

/** «فني PRO» / «شركة» / «عميل» from the requester's verified type (never a name). */
export function whoLabel(proType: string | null | undefined, t: TFunction): string {
  if (proType === 'TECHNICIAN') return t('business.inbox.who.technician');
  if (proType === 'COMPANY') return t('business.inbox.who.company');
  return t('business.inbox.who.customer');
}

export interface ViewDeps {
  t: TFunction;
  locale: Locale;
  /** Injected so this file stays free of RN imports. */
  place: (m: MarketInboxItem) => string;
  date: (iso: string, withTime: boolean) => string;
  money: (amount: number, currency: string, decimals: number | null) => string;
}

const list = (parts: Array<string | null | undefined | false>): string[] => parts.filter((p): p is string => !!p);

/** What was ordered: «كونتاكتور 32 أمبير × 4», else the order's number. */
function orderTitle(row: InboxRow, { t, locale }: ViewDeps): string {
  const p = row.preview;
  if (!p) return t('business.inbox.orderTitle', { number: row.reference ?? row.title });
  const name = locale === 'ar' ? p.nameAr || p.name : p.name || p.nameAr || '';
  return p.quantity > 1 ? `${name} × ${p.quantity}` : name;
}

export function rowView(row: InboxRow, market: MarketInboxItem | undefined, d: ViewDeps): RowView {
  const { t } = d;
  const base: RowView = {
    title: row.title,
    ask: row.action ? t(`business.inbox.tags.${row.action}`) : row.bucket === 'NEW' ? null : t(`business.inbox.buckets.${row.bucket}`),
    facts: [],
    cardFacts: [],
    fresh: row.bucket === 'NEW',
    image: null,
    icon: KIND_ICON[row.kind],
  };

  switch (row.kind) {
    case 'PART_REQUEST': {
      // Waiting for a price: the row's own button asks for it.
      const waiting = row.bucket === 'NEW';
      if (!market) return { ...base, ask: waiting ? null : t('business.inbox.tags.offerSent'), facts: list([row.reference]), cardFacts: list([row.reference]) };
      const lines = market.lineCount ?? 1;
      const quantity = lines > 1 ? t('business.inbox.lines', { count: lines }) : t('business.inbox.pieces', { count: market.quantity });
      const mine = market.myOffer?.status === 'ACTIVE' ? market.myOffer : null;
      const place = d.place(market);
      const who = whoLabel(market.requester?.proType, t);
      const brand = lines > 1 ? null : market.brand;
      // v11: «ضمن طلب من N قطع».
      const batch = market.batchId && (market.batchSize ?? 0) > 1 ? t('trader.batch.chip', { count: market.batchSize ?? 0 }) : null;
      return {
        ...base,
        ask: mine ? t('business.inbox.tags.offerSent') : waiting ? null : base.ask,
        facts: list([
          mine && d.money(Number(mine.minPrice), mine.currency, market.country.currencyDecimals),
          place,
          (lines > 1 || market.quantity > 1) && quantity,
          !!market.requester?.proType && who,
          batch,
        ]),
        cardFacts: list([quantity, brand, place, who, batch]),
        // New only while the trader has not opened it yet.
        fresh: waiting && !market.seen,
        image: market.images?.[0] ?? null,
      };
    }
    case 'PART_ORDER': {
      const more = (row.preview?.lines ?? 1) - 1;
      return {
        ...base,
        title: orderTitle(row, d),
        facts: list([more > 0 && t('business.inbox.moreItems', { count: more }), row.preview ? row.reference : null]),
        image: row.preview?.image ?? null,
      };
    }
    case 'CABIN_ORDER':
      return {
        ...base,
        title: t('business.inbox.cabinTitle', { number: row.reference ?? row.title }),
        facts: list([row.deadline && row.bucket === 'NEW' ? t('business.inbox.respondBy', { date: d.date(row.deadline, true) }) : t('business.inbox.kinds.CABIN_ORDER')]),
      };
    case 'TENDER':
      return { ...base, facts: list([row.deadline ? t('business.inbox.closesOn', { date: d.date(row.deadline, false) }) : row.reference]) };
    case 'RETURN':
      return { ...base, title: t('business.inbox.returnTitle', { number: row.title }), facts: list([row.reference]) };
    case 'INVOICE':
      return {
        ...base,
        title: t('business.inbox.invoiceTitle', { number: row.title }),
        facts: list([row.amount !== undefined && d.money(row.amount, row.currency ?? '', null), row.deadline && t('business.inbox.dueDate', { date: d.date(row.deadline, false) })]),
        fresh: true,
      };
  }
}
