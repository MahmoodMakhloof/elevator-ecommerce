/**
 * Per-line prices of an offer on a multi-item request: unit price × quantity,
 * alternatives and supply time per line, lines the trader did not price, then
 * the items sum, the trader's discount (if any) and the total.
 */

import { StyleSheet, View } from 'react-native';
import { Badge, Divider, Price, Text, formatMoney, useI18n, useTheme, type PartOffer, type RequestLine } from '@montra/core';

interface Props {
  offer: PartOffer;
  lines: RequestLine[];
  decimals: number;
  best: boolean;
}

export function OfferLines({ offer, lines, decimals, best }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const byLine = new Map((offer.lineItems ?? []).map((i) => [i.line, i]));
  const total = offer.total ?? Number(offer.minPrice);
  return (
    <View style={[styles.box, { borderColor: c.border, borderRadius: theme.radius.md }]}>
      {lines.map((l, k) => {
        const item = byLine.get(l.no);
        return (
          <View key={l.no}>
            {k > 0 ? <Divider /> : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="body" tone={item ? 'default' : 'muted'} numberOfLines={2}>{`${l.no}. ${l.name}`}</Text>
                {item ? (
                  <Text variant="small">
                    {[
                      `${t('market.lines.qty', { count: item.quantity })} × ${t('market.lines.each', { price: formatMoney(item.unitPrice, offer.currency, decimals, locale) })}`,
                      item.leadTimeDays != null ? t('market.lines.lead', { duration: t('common.units.days', { count: item.leadTimeDays }) }) : null,
                      item.note,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}
              </View>
              {item?.alternative ? <Badge label={t('market.lines.alternative')} tone="warning" /> : null}
              {item ? (
                <Price amount={item.subtotal} currency={offer.currency} decimals={decimals} variant="body" />
              ) : (
                <Text variant="small" tone="muted">{t('market.lines.notPriced')}</Text>
              )}
            </View>
          </View>
        );
      })}
      <Divider />
      {offer.discount ? (
        <>
          <View style={styles.row}>
            <Text variant="small" style={styles.flex}>{t('market.lines.linesSum')}</Text>
            <Price amount={offer.linesSum ?? total} currency={offer.currency} decimals={decimals} variant="body" />
          </View>
          <View style={styles.row}>
            <Text variant="small" tone="success" style={styles.flex}>{t('market.lines.discount')}</Text>
            <Text variant="small" tone="success">{`− ${formatMoney(offer.discount, offer.currency, decimals, locale)}`}</Text>
          </View>
        </>
      ) : null}
      <View style={styles.row}>
        <Text variant="bodyStrong" style={styles.flex}>{t('market.lines.total')}</Text>
        <Price amount={total} currency={offer.currency} decimals={decimals} variant="subheading" tone={best ? 'success' : 'default'} />
      </View>
    </View>
  );
}

/** "Priced 3 of 5" / "All items priced". */
export function CoverageBadge({ offer }: { offer: PartOffer }) {
  const { t } = useI18n();
  const cov = offer.coverage;
  if (!cov || cov.of <= 1) return null;
  return (
    <Badge
      label={cov.full ? t('market.lines.coversAll') : t('market.lines.covers', { priced: cov.priced, of: cov.of })}
      tone={cov.full ? 'success' : 'warning'}
      icon="list-outline"
    />
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44 },
  flex: { flex: 1, gap: 2 },
});
