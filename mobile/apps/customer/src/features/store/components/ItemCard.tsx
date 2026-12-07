/**
 * OWNER: agent "customer-store".
 * Product tile for the two-column grids. Fixed height so rows line up and
 * FlatList can recycle cells cheaply. Unpriced items say "price on request"
 * instead of showing 0; their page offers the open-market request for them.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Price, storeApi, Text, useI18n, listSeparator } from '@montra/core';
import { productImage, productName, useMoney } from '../lib/format';
import { ProductImage } from './ProductImage';
import { ProBadge, proOf, StruckRegularPrice } from './ProDiscountBadge';

export const ITEM_CARD_HEIGHT = 262;

function ItemCardBase({ item }: { item: storeApi.StoreItem }) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const name = productName(item, locale);
  const priced = item.finalPrice > 0;
  const inStock = item.stockAvailability?.isAvailable;
  const priceLabel = priced ? money(item.finalPrice) : t('store.item.priceOnRequest');
  // Verified pro price (signed-in technician/company): badge over the photo,
  // regular price struck next to theirs, so the fixed card height holds.
  const pro = priced ? proOf(item) : null;
  const a11y = pro
    ? `${name}${listSeparator()}${priceLabel}${listSeparator()}${t(pro.type === 'COMPANY' ? 'store.pro.companyBadge' : 'store.pro.badge')}${listSeparator()}${t('store.pro.regular', { price: money(pro.regularPrice) })}`
    : `${name}${listSeparator()}${priceLabel}`;
  return (
    <Card
      padded={false}
      style={styles.card}
      onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: item.id } })}
      accessibilityLabel={a11y}
    >
      <View style={styles.imageWrap}>
        <ProductImage uri={productImage(item.images)} />
        {pro ? <ProBadge type={pro.type} style={styles.proBadge} /> : null}
      </View>
      <View style={styles.body}>
        <Text variant="label" numberOfLines={2} style={styles.name}>
          {name}
        </Text>
        <View style={styles.priceRow}>
          {priced ? (
            <Price amount={item.finalPrice} currency={storeApi.STORE_CURRENCY} variant="bodyStrong" numberOfLines={1} currencyStyle={styles.currency} />
          ) : (
            <Text variant="bodyStrong" tone="muted" numberOfLines={1}>
              {priceLabel}
            </Text>
          )}
          {pro ? <StruckRegularPrice regularPrice={pro.regularPrice} /> : null}
        </View>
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
  body: { flex: 1, paddingHorizontal: 12, paddingBottom: 12, gap: 4 },
  currency: { fontSize: 12 },
  name: { minHeight: 40 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, overflow: 'hidden' },
  proBadge: { position: 'absolute', top: 12, start: 12 },
});
