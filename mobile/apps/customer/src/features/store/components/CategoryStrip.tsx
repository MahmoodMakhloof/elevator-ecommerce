/**
 * The store's categories as one row to swipe: the photo on white with its name under it.
 * It holds its place while loading; a failure or an empty list hides it (the search and
 * the products under it still work).
 */

import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { assetUrl, listSeparator, localizedName, SkeletonBox, Text, useI18n, useTheme, type storeApi } from '@montra/core';
import { ProductImage } from './ProductImage';

const TILE = 68;

export function CategoryStrip({ categories, loading }: { categories: storeApi.StoreCategory[]; loading: boolean }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  if (!loading && categories.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {loading
        ? Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={styles.item}>
              <SkeletonBox width={TILE} height={TILE} />
              <SkeletonBox width={52} height={12} />
            </View>
          ))
        : categories.map((c) => {
            const name = localizedName(c, locale);
            return (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: c.id } })}
                accessibilityRole="button"
                accessibilityLabel={`${name}${listSeparator()}${t('store.home.productCount', { count: c._count?.items ?? 0 })}`}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              >
                <View style={[styles.tile, { borderRadius: theme.radius.lg, backgroundColor: theme.colors.photo, borderColor: theme.colors.border }]}>
                  <ProductImage uri={assetUrl(c.image)} iconSize={24} />
                </View>
                <Text variant="small" center numberOfLines={2} style={styles.name}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 12, paddingHorizontal: 16, paddingTop: 16 },
  item: { width: 76, gap: 6, alignItems: 'center' },
  tile: { width: TILE, height: TILE, padding: 6, borderWidth: 1, overflow: 'hidden' },
  name: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  pressed: { opacity: 0.8 },
});
