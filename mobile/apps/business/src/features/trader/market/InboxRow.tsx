import { memo } from 'react';
import { Price, formatMoney, joinList, placeLabel, relativeTime, useI18n, type InboxItem } from '@montra/core';
import { DenseRow, type RowTone } from '../../business/dense/DenseRow';
import { whoLabel } from '../../business/inboxView';

/**
 * One quote request in «طلبات عرض سعر» (v2 InboxRow pattern, as in «الصندوق»):
 * photo, title, time, place · quantity, then what is asked of the trader and who
 * is asking (verified type + how many requests they made on Montra, as RequesterBadge
 * on the detail). The amber side bar marks requests the trader has not opened yet;
 * my price (or the confirmed deal amount) sits at the end, in Price.
 * Memoised: the list re-renders on every 30 s poll.
 */
export const InboxRow = memo(function InboxRow({ item, onPress }: { item: InboxItem; onPress: (id: string) => void }) {
  const { t, locale } = useI18n();
  const decimals = item.country.currencyDecimals;
  const offer = item.myOffer;
  const active = offer?.status === 'ACTIVE' ? offer : null;
  // Ended requests (tabs closed/history) show why instead of «سعّر الآن».
  const ended = item.status && item.status !== 'OPEN' ? item.status : null;
  const deal = offer?.deal ?? null;

  let tag: string;
  let tone: RowTone;
  if (deal?.status === 'CONFIRMED') {
    tag = t('trader.market.dealConfirmed');
    tone = 'done';
  } else if (deal?.status === 'LOST') {
    tag = t('trader.market.dealLost');
    tone = 'closed';
  } else if (ended) {
    tag = t(`trader.market.status${ended}`);
    tone = 'closed';
  } else if (active) {
    tag = active.contacted ? t('trader.market.contacted') : t('business.inbox.tags.offerSent');
    tone = active.contacted ? 'done' : 'active';
  } else if (offer?.status === 'WITHDRAWN') {
    tag = t('trader.market.offerWithdrawn');
    tone = 'closed';
  } else if (offer?.status === 'EXPIRED') {
    tag = t('trader.market.offerExpired');
    tone = 'closed';
  } else {
    tag = t('business.inbox.tags.price');
    tone = 'new';
  }

  const lines = item.lineCount ?? 1;
  const meta = [
    placeLabel(item, locale),
    lines > 1 ? t('business.inbox.lines', { count: lines }) : t('business.inbox.pieces', { count: item.quantity }),
    lines <= 1 ? item.brand : null,
    // v11: «ضمن طلب من N قطع» (several parts sent together by one customer).
    item.batchId && (item.batchSize ?? 0) > 1 ? t('trader.batch.chip', { count: item.batchSize ?? 0 }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // Second muted line: who is asking (history) and the competition so far.
  const note = joinList([
    t('trader.requester.requestsCount', { count: item.requester?.requestsCount ?? 0 }),
    active || ended ? null : item.offersCount > 0 ? t('trader.market.offers', { count: item.offersCount }) : t('trader.market.noOffersYet'),
  ]);
  const verified = item.requester?.proType === 'TECHNICIAN' || item.requester?.proType === 'COMPANY';
  const priceText =
    deal?.status === 'CONFIRMED' && deal.amount != null
      ? formatMoney(deal.amount, deal.currency ?? offer!.currency, decimals, locale)
      : active
        ? formatMoney(active.minPrice, active.currency, decimals, locale)
        : null;
  const when = relativeTime(item.createdAt, t);
  const who = whoLabel(item.requester?.proType, t);

  const trailing =
    deal?.status === 'CONFIRMED' && deal.amount != null ? (
      <Price amount={deal.amount} currency={deal.currency ?? offer!.currency} decimals={decimals} variant="label" currencyStyle={{ fontSize: 12 }} />
    ) : active ? (
      <Price amount={active.minPrice} currency={active.currency} decimals={decimals} variant="label" currencyStyle={{ fontSize: 12 }} />
    ) : undefined;

  return (
    <DenseRow
      title={item.title}
      when={when}
      meta={meta}
      note={note}
      tag={tag}
      tone={tone}
      who={who}
      whoVerified={verified}
      fresh={!item.seen && !ended && !offer}
      image={item.images?.[0] ?? null}
      icon={item.images === null ? 'mic-outline' : 'cube-outline'}
      trailing={trailing}
      onPress={() => onPress(item.id)}
      accessibilityLabel={joinList([t('trader.market.openRequestA11y', { title: item.title }), when, meta, tag, who, note, priceText])}
      accessibilityHint={!item.seen ? t('trader.market.unseenA11y') : undefined}
    />
  );
});
