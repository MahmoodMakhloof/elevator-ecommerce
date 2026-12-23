/**
 * «جدول المقارنة»: the offers side by side, one column per trader (cheapest first), one row per
 * fact: price, arrival, warranty, part, rating, distance; then each line's unit price for a
 * multi-line request. The facts' names stay in place while the traders scroll sideways. The best
 * value of a row is bold; the cheapest trader's column is tinted. Each column ends with «التفاصيل».
 */

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Button, Modal, Text, formatMoney, formatNumber, useI18n, useMarketCopy, useTheme, type PartOffer, type RequestLine } from '@montra/core';
import { availabilityText, cheapestOffer, isPartial, offerPrice, partText, sortOffersBy } from './offerFacts';

interface Props {
  visible: boolean;
  onClose: () => void;
  offers: PartOffer[];
  lines: RequestLine[];
  decimals: number;
  onOpen: (offer: PartOffer) => void;
}

const NAMES = 92;
/** The sheet's own side padding. */
const SHEET_INSET = 16;
/** Three traders or more: part of the third stays in sight, so it is clear the table scrolls. */
const VISIBLE_COLS = 2.35;
/** Both halves of a row share one height, so they line up without measuring. */
const HEAD = 64;
const ROW = 56;

interface Row {
  key: string;
  name: string;
  /** Index of the best value's column(s), shown bold. */
  best: (o: PartOffer) => boolean;
  cell: (o: PartOffer) => ReactNode;
}

export function CompareOffers({ visible, onClose, offers, lines, decimals, onOpen }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const cols = sortOffersBy(offers, 'price');
  const cheapest = cheapestOffer(offers);
  const room = useWindowDimensions().width - 2 * SHEET_INSET - NAMES;
  const colWidth = Math.max(104, Math.floor(room / Math.min(Math.max(cols.length, 1), VISIBLE_COLS)));
  const money = (n: number, cur: string) => formatMoney(n, cur, decimals, locale);
  /** Best = the lowest / highest known value, only when the offers really differ on it. */
  const pick = (value: (o: PartOffer) => number | null | undefined, dir: 'low' | 'high') => {
    const known = cols.map(value).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const top = known.length ? (dir === 'low' ? Math.min(...known) : Math.max(...known)) : null;
    const differs = known.length < cols.length || new Set(known).size > 1;
    return (o: PartOffer) => top !== null && differs && value(o) === top;
  };
  const none = t('market.compare.none');

  const rows: Row[] = [
    { key: 'price', name: t('market.offer.price'), best: (o) => o.id === cheapest?.id, cell: (o) => money(offerPrice(o), o.currency) },
    { key: 'delivery', name: t('market.compare.delivery'), best: pick((o) => o.deliveryDays, 'low'), cell: (o) => availabilityText(o, t) ?? none },
    { key: 'warranty', name: t('journey.offer.warranty'), best: pick((o) => o.warrantyMonths, 'high'), cell: (o) => (o.warrantyMonths ? t('common.units.months', { count: o.warrantyMonths }) : none) },
    { key: 'part', name: t('market.compare.part'), best: () => false, cell: (o) => partText(o, t) ?? none },
    {
      key: 'rating',
      name: t('market.compare.rating'),
      best: pick((o) => (o.trader.rating > 0 ? o.trader.rating : null), 'high'),
      cell: (o) => (o.trader.rating > 0 ? `${formatNumber(o.trader.rating, 1)}${o.trader.ratingCount ? ` (${t('journey.offer.ratings', { count: o.trader.ratingCount })})` : ''}` : mt('market.offer.newTrader')),
    },
    ...(cols.some((o) => o.distanceKm !== null && o.distanceKm !== undefined)
      ? [{ key: 'distance', name: t('market.compare.distance'), best: pick((o) => o.distanceKm, 'low'), cell: (o: PartOffer) => (o.distanceKm === null || o.distanceKm === undefined ? none : t('roleHome.km', { km: o.distanceKm })) }]
      : []),
    ...(lines.length > 1
      ? lines.map((l): Row => {
          const unit = (o: PartOffer) => o.lineItems?.find((i) => i.line === l.no);
          return {
            key: `line-${l.no}`,
            name: `${l.no}. ${l.name} ×${l.quantity}`,
            best: pick((o) => unit(o)?.unitPrice, 'low'),
            cell: (o) => {
              const item = unit(o);
              if (!item) return none;
              return `${money(item.unitPrice, o.currency)}${item.alternative ? ` (${t('market.lines.alternative')})` : ''}`;
            },
          };
        })
      : []),
  ];

  return (
    <Modal visible={visible} onClose={onClose} title={t('market.compare.title')}>
      <View style={styles.table}>
        <View style={styles.names}>
          <View style={styles.head} />
          {rows.map((r) => (
            <View key={r.key} style={[styles.row, { borderTopColor: c.divider }]}>
              <Text variant="small" tone="muted" numberOfLines={2} style={styles.cell}>
                {r.name}
              </Text>
            </View>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.flex}>
          {cols.map((o) => {
            const best = o.id === cheapest?.id;
            return (
              <View key={o.id} style={[styles.col, { width: colWidth }, best && { backgroundColor: c.actionSoft, borderTopColor: c.action, borderRadius: theme.radius.sm }]}>
                <View style={styles.head}>
                  <Text variant="label" numberOfLines={2} style={styles.trader}>
                    {o.trader.companyName}
                  </Text>
                  {isPartial(o) && o.coverage ? (
                    <Text variant="small" tone="warning" numberOfLines={1}>
                      {t('market.lines.covers', { priced: o.coverage.priced, of: o.coverage.of })}
                    </Text>
                  ) : null}
                </View>
                {rows.map((r) => {
                  const strong = r.key === 'price' || r.best(o);
                  return (
                    <View key={r.key} style={[styles.row, { borderTopColor: best ? c.border : c.divider }]} accessible>
                      <Text variant="small" tabular numberOfLines={2} style={[styles.cell, { color: c.text }, strong && styles.strong, r.key === 'price' && styles.price]} accessibilityLabel={`${r.name}: ${String(r.cell(o))}`}>
                        {r.cell(o)}
                      </Text>
                    </View>
                  );
                })}
                <View style={styles.action}>
                  <Button label={t('journey.offers.open')} accessibilityLabel={`${t('journey.offers.open')}: ${o.trader.companyName}`} variant={best ? 'actionOutline' : 'outline'} size="sm" fullWidth onPress={() => onOpen(o)} />
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  table: { flexDirection: 'row' },
  names: { width: NAMES, paddingTop: 3 },
  col: { borderTopWidth: 3, borderTopColor: 'transparent', paddingBottom: 4 },
  head: { height: HEAD, justifyContent: 'center', paddingHorizontal: 8 },
  trader: { fontWeight: '700' },
  row: { height: ROW, borderTopWidth: 1, justifyContent: 'center' },
  cell: { fontSize: 13, paddingHorizontal: 8 },
  strong: { fontWeight: '700' },
  price: { fontSize: 15 },
  action: { paddingHorizontal: 8, paddingVertical: 8 },
});
