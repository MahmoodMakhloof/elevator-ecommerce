/**
 * «يحتاج ردك» (S-Tech / S-Company / S-Customer): an open request that has
 * offers — title, offers badge, its floors, and the cheapest offer with
 * «قارن العروض». The whole card opens the offers (T-Offers).
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, FloorIndicator, Price, Text, marketFloors, useI18n, type PartRequestSummary } from '@montra/core';
import { summaryFloor } from '../market/stage';

export function NeedsReplyCard({ item, newOffers }: { item: PartRequestSummary; newOffers?: number }) {
  const { t } = useI18n();
  // «عرضان جديدان» when the role summary says how many arrived in the last 24 h.
  const offers = newOffers ? t('roleHome.newOffersBadge', { count: newOffers }) : t('roleHome.offersBadge', { count: item.offersCount });
  return (
    <Card
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.id } })}
      accessibilityLabel={`${item.title}. ${offers}`}
      accessibilityHint={t('roleHome.compare')}
    >
      <View style={styles.gap}>
        <View style={styles.titleRow}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {item.title}
          </Text>
          {item.offersCount > 0 ? <Badge label={offers} tone="verified" /> : null}
        </View>
        <FloorIndicator steps={marketFloors(t)} current={summaryFloor(item)} />
        <View style={styles.footer}>
          {item.bestPrice !== null && item.bestPrice !== undefined ? (
            <View style={styles.best}>
              <Text variant="small" tone="muted">
                {t('roleHome.lowest')}
              </Text>
              <Price amount={item.bestPrice} currency={item.country.currency} decimals={item.country.currencyDecimals} variant="label" style={styles.price} />
            </View>
          ) : (
            <Text variant="small" tone="muted">
              {t('roleHome.waitingOffers')}
            </Text>
          )}
          {item.offersCount > 0 ? (
            <Text variant="label" tone="link">
              {t('roleHome.compare')}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  best: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  price: { fontWeight: '700' },
});
