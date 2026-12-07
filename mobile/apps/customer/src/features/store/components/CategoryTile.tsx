/**
 * OWNER: agent "customer-store".
 * Category square for the Store tab grid (image when the admin set one,
 * otherwise a generic icon) with its visible product count.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { assetUrl, Card, localizedName, Text, useI18n, type storeApi, listSeparator } from '@montra/core';
import { ProductImage } from './ProductImage';

function CategoryTileBase({ category }: { category: storeApi.StoreCategory }) {
  const { t, locale } = useI18n();
  const name = localizedName(category, locale);
  const count = category._count?.items ?? 0;
  return (
    // Premium surface (ق٢): shadow-1, radius 16, no border.
    <Card
      onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: category.id } })}
      accessibilityLabel={`${name}${listSeparator()}${t('store.home.productCount', { count })}`}
      padded={false}
      style={styles.tile}
    >
      <View style={styles.image}>
        <ProductImage uri={assetUrl(category.image)} size={56} contentFit="cover" />
      </View>
      <Text variant="label" center numberOfLines={2}>
        {name}
      </Text>
      <Text variant="small" tone="muted" center tabular>
        {t('store.home.productCount', { count })}
      </Text>
    </Card>
  );
}

export const CategoryTile = memo(CategoryTileBase);

const styles = StyleSheet.create({
  tile: { width: '30%', flexGrow: 1, padding: 12, gap: 4, alignItems: 'center', minHeight: 132 },
  image: { marginBottom: 4 },
});
