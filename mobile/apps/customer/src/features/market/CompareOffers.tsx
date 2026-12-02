/**
 * Lines × traders: each trader's unit price per line (empty when not priced)
 * and the totals, cheapest total first. Horizontal scroll for many traders.
 */

import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal, Text, formatMoney, useI18n, useTheme, type PartOffer, type RequestLine } from '@montra/core';

interface Props {
  visible: boolean;
  onClose: () => void;
  offers: PartOffer[];
  lines: RequestLine[];
  decimals: number;
}

const COL = 112;
const FIRST = 140;

export function CompareOffers({ visible, onClose, offers, lines, decimals }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const money = (n: number, cur: string) => formatMoney(n, cur, decimals, locale);
  const cheapest = new Map<number, number>();
  for (const o of offers) for (const i of o.lineItems ?? []) cheapest.set(i.line, Math.min(cheapest.get(i.line) ?? Infinity, i.unitPrice));
  const cell = (w: number) => [styles.cell, { width: w, borderColor: c.border }];

  return (
    <Modal visible={visible} onClose={onClose} title={t('market.lines.compareTitle')}>
      <ScrollView horizontal>
        <View>
          <View style={styles.row}>
            <View style={cell(FIRST)}>
              <Text variant="label">{t('market.lines.compareItem')}</Text>
            </View>
            {offers.map((o) => (
              <View key={o.id} style={cell(COL)}>
                <Text variant="label" numberOfLines={2}>{o.trader.companyName}</Text>
              </View>
            ))}
          </View>
          {lines.map((l) => (
            <View key={l.no} style={styles.row}>
              <View style={cell(FIRST)}>
                <Text variant="small" numberOfLines={2}>{`${l.no}. ${l.name} ×${l.quantity}`}</Text>
              </View>
              {offers.map((o) => {
                const item = o.lineItems?.find((i) => i.line === l.no);
                const low = item && cheapest.get(l.no) === item.unitPrice;
                return (
                  <View key={o.id} style={cell(COL)}>
                    <Text variant="small" tone={item ? (low ? 'success' : 'default') : 'muted'}>
                      {item ? `${money(item.unitPrice, o.currency)}${item.alternative ? ` (${t('market.lines.alternative')})` : ''}` : '—'}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
          <View style={styles.row}>
            <View style={cell(FIRST)}>
              <Text variant="bodyStrong">{t('market.lines.total')}</Text>
            </View>
            {offers.map((o) => (
              <View key={o.id} style={cell(COL)}>
                <Text variant="bodyStrong">{money(o.total ?? Number(o.minPrice), o.currency)}</Text>
                {o.coverage && !o.coverage.full ? (
                  <Text variant="small" tone="warning">{t('market.lines.covers', { priced: o.coverage.priced, of: o.coverage.of })}</Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  cell: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8, paddingHorizontal: 6, minHeight: 44, justifyContent: 'center' },
});
