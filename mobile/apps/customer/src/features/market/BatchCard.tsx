/**
 * One «طلباتي» row for a batch (v11): «طلب من N قطع», the first part names,
 * the newest date and the offers so far across the loaded parts. Opens the
 * batch detail, where each part is its own request with its own offers.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, Icon, Text, joinList, placeLabel, relativeTime, useI18n, useTheme, type PartRequestSummary } from '@montra/core';

export function BatchCard({ batchId, size, requests }: { batchId: string; size: number; requests: PartRequestSummary[] }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const first = requests[0];
  const offers = requests.reduce((n, r) => n + (r.offersCount || 0), 0);
  const open = requests.some((r) => r.status === 'OPEN');
  const names = joinList(requests.slice(0, 3).map((r) => r.title));
  const title = t('market.batch.cardTitle', { count: size });
  const offersText = offers > 0 ? t('market.list.offers', { count: offers }) : open ? t('market.list.waiting') : t('market.batch.ended');

  return (
    <Card
      onPress={() => router.push({ pathname: '/request/batch/[batchId]', params: { batchId } })}
      accessibilityLabel={joinList([title, names, offersText])}
      padded={false}
    >
      <View style={[styles.row, { padding: theme.spacing.md }]}>
        <View style={[styles.icon, { borderRadius: theme.radius.md, backgroundColor: c.accent }]}>
          <Icon name="layers-outline" size={26} color={c.accentText} />
        </View>
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="small" numberOfLines={1}>
            {names}
          </Text>
          <Text variant="small" tone="muted" numberOfLines={1}>
            {`${placeLabel(first, locale)} · ${relativeTime(first.createdAt, t)}`}
          </Text>
          <Text variant="label" tone={offers > 0 ? 'electric' : 'muted'} numberOfLines={1}>
            {offersText}
          </Text>
        </View>
        <Icon name="chevron-forward" size={20} color={c.textMuted} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icon: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
});
