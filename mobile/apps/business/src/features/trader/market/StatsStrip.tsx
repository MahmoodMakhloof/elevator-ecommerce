/**
 * The trader's open-market numbers in one line of one card: offers sent, response rate,
 * customers who made contact, confirmed deals, rating. A tap opens «تقرير الشهر». It scrolls
 * away with the list, so the requests waiting for a price own the screen.
 */
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, Icon, Text, joinList, useI18n, useMarketMode, useTheme, type TraderMarketStats } from '@montra/core';

export function StatsStrip({ stats }: { stats: TraderMarketStats }) {
  const { t } = useI18n();
  const theme = useTheme();
  const { managed } = useMarketMode();
  const c = theme.colors;
  const cells: Array<{ key: string; value: string; star?: boolean }> = [
    { key: 'offers', value: String(stats.offersSent) },
    { key: 'response', value: stats.responseRate == null ? '—' : `${stats.responseRate}%` },
    // Managed market: customers never contact the supplier, so this would always read 0.
    ...(managed ? [] : [{ key: 'contacted', value: String(stats.contacted) }]),
    ...(stats.confirmedDeals ? [{ key: 'deals', value: String(stats.confirmedDeals) }] : []),
    { key: 'rating', value: stats.ratingCount ? stats.rating.toFixed(1) : '—', star: stats.ratingCount > 0 },
  ];
  return (
    <Card
      padded={false}
      onPress={() => router.push('/trader/market-report')}
      accessibilityLabel={joinList([t('trader.monthReport.link'), ...cells.map((x) => `${t(`trader.market.strip.${x.key}`)} ${x.value}`)])}
      style={styles.card}
    >
      {cells.map((x, i) => (
        <View key={x.key} style={[styles.cell, i > 0 && { borderStartWidth: 1, borderStartColor: c.divider }]}>
          <View style={styles.value}>
            <Text variant="bodyStrong" tabular style={styles.number}>
              {x.value}
            </Text>
            {x.star ? <Icon name="star" size={12} color={c.signal} /> : null}
          </View>
          <Text variant="small" center numberOfLines={1} style={styles.label}>
            {t(`trader.market.strip.${x.key}`)}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', paddingVertical: 12, marginHorizontal: 16 },
  cell: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  number: { fontWeight: '700' },
  label: { fontSize: 12 },
});
