/**
 * OWNER: agent "customer-store".
 * Category square for the Store tab grid (image when the admin set one,
 * otherwise a generic icon) with its visible product count.
 */

import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { assetUrl, localizedName, Text, useI18n, useTheme, type storeApi, listSeparator } from '@montra/core';
import { ProductImage } from './ProductImage';

function CategoryTileBase({ category }: { category: storeApi.StoreCategory }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const name = localizedName(category, locale);
  const count = category._count?.items ?? 0;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: category.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${name}${listSeparator()}${t('store.home.productCount', { count })}`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={styles.image}>
        <ProductImage uri={assetUrl(category.image)} size={56} contentFit="cover" />
      </View>
      <Text variant="label" center numberOfLines={2}>
        {name}
      </Text>
      <Text variant="small" center>
        {t('store.home.productCount', { count })}
      </Text>
    </Pressable>
  );
}

export const CategoryTile = memo(CategoryTileBase);

const styles = StyleSheet.create({
  tile: { width: '31%', flexGrow: 1, borderWidth: 1, padding: 8, gap: 4, alignItems: 'center', minHeight: 132 },
  image: { marginBottom: 4 },
});
