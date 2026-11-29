/**
 * OWNER: agent "customer-store".
 * Product tile for the two-column grids. Fixed height so rows line up and
 * FlatList can recycle cells cheaply. Unpriced items say "price on request"
 * instead of showing 0 — they go to the team as a quote from the cart.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Text, useI18n, type storeApi, listSeparator } from '@montra/core';
import { productImage, productName, useMoney } from '../lib/format';
import { ProductImage } from './ProductImage';

export const ITEM_CARD_HEIGHT = 262;

function ItemCardBase({ item }: { item: storeApi.StoreItem }) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const name = productName(item, locale);
  const priced = item.finalPrice > 0;
  const inStock = item.stockAvailability?.isAvailable;
  const priceLabel = priced ? money(item.finalPrice) : t('store.item.priceOnRequest');
  return (
    <Card
      padded={false}
      style={styles.card}
      onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: item.id } })}
      accessibilityLabel={`${name}${listSeparator()}${priceLabel}`}
    >
      <View style={styles.imageWrap}>
        <ProductImage uri={productImage(item.images)} />
      </View>
      <View style={styles.body}>
        <Text variant="label" numberOfLines={2} style={styles.name}>
          {name}
        </Text>
        <Text variant="bodyStrong" tone={priced ? 'default' : 'muted'} numberOfLines={1}>
          {priceLabel}
        </Text>
        {priced ? (
          <Badge label={inStock ? t('store.item.inStock') : t('store.item.outOfStock')} tone={inStock ? 'success' : 'neutral'} />
        ) : (
          <Badge label={t('store.item.quoteBadge')} tone="primary" />
        )}
      </View>
    </Card>
  );
}

export const ItemCard = memo(ItemCardBase);

const styles = StyleSheet.create({
  card: { flex: 1, height: ITEM_CARD_HEIGHT },
  imageWrap: { height: 140, padding: 8 },
  body: { flex: 1, paddingHorizontal: 10, paddingBottom: 10, gap: 4 },
  name: { minHeight: 40 },
});
