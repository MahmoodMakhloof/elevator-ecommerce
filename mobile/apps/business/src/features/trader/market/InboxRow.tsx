import { memo } from 'react';
import { Price, formatMoney, joinList, relativeTime, useI18n, useSession, type InboxItem } from '@montra/core';
import { InboxCardRow } from '../../business/InboxCardRow';
import { shortPlace } from '../../business/inboxPlace';
import { whoLabel } from '../../business/inboxView';

/**
 * One quote request in «طلبات عرض سعر», the same row as in «الصندوق»: photo, title (bold until
 * opened), then what matters now — the competition so far, my offer's state, or how it ended —
 * with place · quantity · who · when after it. «سعّر» answers a waiting request; my price (or
 * the confirmed deal's amount) takes its place once it is sent.
 * Memoised: the list re-renders on every 30 s poll.
 */
export const InboxRow = memo(function InboxRow({ item, first, last, onPress }: { item: InboxItem; first: boolean; last: boolean; onPress: (id: string) => void }) {
  const { t, locale } = useI18n();
  const home = useSession((x) => x.user?.countryCode);
  const decimals = item.country.currencyDecimals;
  const offer = item.myOffer;
  const active = offer?.status === 'ACTIVE' ? offer : null;
  // Ended requests (tabs closed/history) show why instead of «سعّر».
  const ended = item.status && item.status !== 'OPEN' ? item.status : null;
  const deal = offer?.deal ?? null;
  const waiting = !ended && !offer;

  let ask: string;
  let good = false;
  if (deal?.status === 'CONFIRMED') {
    ask = t('trader.market.dealConfirmed');
    good = true;
  } else if (deal?.status === 'LOST') ask = t('trader.market.dealLost');
  else if (ended) ask = t(`trader.market.status${ended}`);
  else if (active) {
    ask = active.contacted ? t('trader.market.contacted') : t('business.inbox.tags.offerSent');
    good = !!active.contacted;
  } else if (offer?.status === 'WITHDRAWN') ask = t('trader.market.offerWithdrawn');
  else if (offer?.status === 'EXPIRED') ask = t('trader.market.offerExpired');
  else ask = item.offersCount > 0 ? t('trader.market.offers', { count: item.offersCount }) : t('trader.market.noOffersYet');

  const lines = item.lineCount ?? 1;
  const when = relativeTime(item.createdAt, t);
  const facts = [
    shortPlace(item, home, locale),
    lines > 1 ? t('business.inbox.lines', { count: lines }) : item.quantity > 1 ? t('business.inbox.pieces', { count: item.quantity }) : null,
    lines <= 1 ? item.brand : null,
    // v11: «ضمن طلب من N قطع» (several parts sent together by one customer).
    item.batchId && (item.batchSize ?? 0) > 1 ? t('trader.batch.chip', { count: item.batchSize ?? 0 }) : null,
    whoLabel(item.requester?.proType, t),
    when,
  ].filter((x): x is string => !!x);

  const price =
    deal?.status === 'CONFIRMED' && deal.amount != null
      ? { amount: deal.amount, currency: deal.currency ?? offer!.currency }
      : active
        ? { amount: active.minPrice, currency: active.currency }
        : null;

  return (
    <InboxCardRow
      title={item.title}
      ask={ask}
      askTone={good ? 'success' : 'default'}
      detail={facts.join(' · ')}
      fresh={!item.seen && waiting}
      image={item.images?.[0] ?? null}
      icon={item.images === null ? 'mic-outline' : 'cube-outline'}
      action={waiting ? t('business.inbox.actions.price') : null}
      trailing={price ? <Price amount={price.amount} currency={price.currency} decimals={decimals} variant="label" currencyStyle={{ fontSize: 12 }} /> : undefined}
      first={first}
      last={last}
      onPress={() => onPress(item.id)}
      accessibilityLabel={joinList([t('trader.market.openRequestA11y', { title: item.title }), ask, ...facts, price ? formatMoney(price.amount, price.currency, decimals, locale) : null])}
      accessibilityHint={!item.seen ? t('trader.market.unseenA11y') : undefined}
    />
  );
});
