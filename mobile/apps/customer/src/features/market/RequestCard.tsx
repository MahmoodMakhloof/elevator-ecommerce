/** A request row: first photo, title, status, place, age, offers and best price in the request's currency. */

import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Card,
  Icon,
  Text,
  assetUrl,
  formatMoney,
  placeLabel,
  relativeTime,
  useI18n,
  useTheme,
  type PartRequestSummary,
} from '@montra/core';
import { StatusBadge } from './StatusBadge';

export function RequestCard({ item, onPress, compact }: { item: PartRequestSummary; onPress: () => void; compact?: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const photo = assetUrl(item.images?.[0]);
  const size = compact ? 56 : 68;
  const best =
    item.bestPrice !== null && item.bestPrice !== undefined
      ? formatMoney(item.bestPrice, item.country.currency, item.country.currencyDecimals, locale)
      : null;
  const offersText = item.offersCount > 0 ? t('market.list.offers', { count: item.offersCount }) : t('market.list.waiting');

  return (
    <Card onPress={onPress} accessibilityLabel={`${t('market.list.openA11y', { title: item.title })}, ${offersText}`} padded={false}>
      <View style={[styles.row, { padding: theme.spacing.md }]}>
        {photo ? (
          <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: theme.radius.md, backgroundColor: c.muted }} contentFit="cover" recyclingKey={item.id} />
        ) : (
          <View style={[styles.placeholder, { width: size, height: size, borderRadius: theme.radius.md, backgroundColor: c.accent }]}>
            <Icon name="cube-outline" size={26} color={c.accentText} />
          </View>
        )}
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {item.title}
            </Text>
            <StatusBadge status={item.status} />
          </View>
          <Text variant="small" numberOfLines={1}>
            {`${placeLabel(item, locale)} · ${relativeTime(item.createdAt, t)}`}
          </Text>
          <Text variant="label" tone={item.offersCount > 0 ? 'electric' : 'muted'} numberOfLines={1}>
            {best ? `${offersText} · ${t('market.list.bestPrice', { price: best })}` : offersText}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
