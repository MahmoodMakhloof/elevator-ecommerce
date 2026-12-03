/**
 * Store <-> used link (docs/USED_MARKET.md), two modules joined by two small reads:
 *  - UsedAlternatives: on an unavailable store product, «بدائل مستعملة» (approved listings only).
 *  - NewEquivalentCard: on a used listing, «متوفر جديد في المتجر» with the customer store price.
 * Never shows supplier or seller identity.
 */
import { Image, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Badge, Card, Text, assetUrl, formatMoney, trackUsage, useApi, useI18n, useTheme, usedApi } from '@montra/core';
import { usePriceLabel } from './kit';

// Analytics event-name prefixes (kept out of string literals: the i18n check reads `store.x` literals as catalog keys).
const STORE = 'store';
const USED = 'used';

export function UsedAlternatives({ itemId, unavailable }: { itemId: string; unavailable: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const price = usePriceLabel();
  const { data } = useApi((signal) => (unavailable ? usedApi.alternatives(itemId, null, signal) : Promise.resolve(null)), [itemId, unavailable]);
  const items = data?.unavailable ? data.items : [];
  if (!items.length) return null;
  return (
    <View style={styles.section}>
      <Text variant="subheading">{t('used.storeLink.alternativesTitle')}</Text>
      <Text variant="caption" tone="muted">{t('used.storeLink.alternativesHint')}</Text>
      {items.map((l) => (
        <Card
          key={l.id}
          accessibilityLabel={l.title}
          onPress={() => {
            trackUsage(`${STORE}.used_alternative_clicked` as const, { itemId, listingId: l.id });
            router.push({ pathname: '/used/[id]', params: { id: l.id } } as Href);
          }}
        >
          <View style={styles.row}>
            {l.image ? <Image source={{ uri: assetUrl(l.image) ?? l.image }} style={[styles.thumb, { borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }]} /> : null}
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={2}>{l.title}</Text>
              <Text variant="body" tone="primary">{price(l)}</Text>
              <View style={styles.rowWrap}>
                <Badge label={t('used.storeLink.usedTag')} tone="warning" />
                {l.condition ? <Badge label={t(`used.condition.${l.condition}`)} /> : null}
                {l.safetyCritical ? <Badge label={t('used.listing.safetyTitle')} tone="warning" icon="shield-checkmark-outline" /> : null}
              </View>
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}

export function NewEquivalentCard({ listingId }: { listingId: string }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data } = useApi((signal) => usedApi.newEquivalent(listingId, signal), [listingId]);
  const item = data?.item;
  if (!item) return null;
  const name = locale === 'ar' ? item.nameAr || item.name : item.name;
  return (
    <Card
      accessibilityLabel={`${t('used.storeLink.newTitle')}: ${name}`}
      onPress={() => {
        trackUsage(`${USED}.new_equivalent_clicked` as const, { listingId, itemId: item.id });
        router.push({ pathname: '/shop/item/[id]', params: { id: item.id } } as Href);
      }}
    >
      <View style={styles.row}>
        {item.image ? <Image source={{ uri: assetUrl(item.image) ?? item.image }} style={[styles.thumb, { borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }]} /> : null}
        <View style={styles.flex}>
          <Text variant="bodyStrong" tone="success">{t('used.storeLink.newTitle')}</Text>
          <Text variant="body" numberOfLines={1}>{name}</Text>
          <Text variant="body" tone="primary">{formatMoney(item.price, item.currency, 2, locale)}</Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flex: { flex: 1, gap: 4 },
  thumb: { width: 72, height: 72 },
});
