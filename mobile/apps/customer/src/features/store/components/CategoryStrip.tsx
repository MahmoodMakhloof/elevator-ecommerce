/**
 * The places of the lift as one row to swipe: the picture on white with its name under it. It holds its place while
 * loading; a failure or an empty list hides it (the search and the products under it still work).
 */

import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, listSeparator, localizedName, shelfPicture, SkeletonBox, Text, useI18n, useTheme, type storeApi } from '@montra/core';
import { ProductImage } from './ProductImage';
import { openShelf } from './ShelfGrid';

const TILE = 84;

export interface CategoryStripProps {
  categories: storeApi.StoreCategory[];
  loading: boolean;
  /** Instead of opening the place: on the page that lists them all, goes to it. */
  onChoose?: (category: storeApi.StoreCategory) => void;
}

export function CategoryStrip({ categories, loading, onChoose }: CategoryStripProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  if (!loading && categories.length === 0) return null;
  const tile = [styles.tile, { borderRadius: theme.radius.lg, backgroundColor: c.photo, borderColor: c.border }];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {loading ? (
        Array.from({ length: 4 }).map((_, i) => (
          <View key={i} style={styles.item}>
            <SkeletonBox width={TILE} height={TILE} />
            <SkeletonBox width={60} height={12} />
          </View>
        ))
      ) : (
        <>
          {onChoose ? null : (
            <Pressable onPress={() => router.push('/shop/categories')} accessibilityRole="button" accessibilityLabel={t('store.category.every')} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View style={[tile, styles.every, { backgroundColor: c.actionSoft, borderColor: c.actionSoft }]}>
                <Icon name="grid-outline" size={28} color={c.actionText} />
              </View>
              <Text variant="small" center numberOfLines={2} style={styles.name}>
                {t('store.category.every')}
              </Text>
            </Pressable>
          )}
          {categories.map((x) => {
            const name = localizedName(x, locale);
            return (
              <Pressable
                key={x.id}
                onPress={() => (onChoose ? onChoose(x) : openShelf(x.id))}
                accessibilityRole="button"
                accessibilityLabel={`${name}${listSeparator()}${t('store.home.productCount', { count: x._count?.items ?? 0 })}`}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              >
                <View style={tile}>
                  <ProductImage uri={shelfPicture(x.image)} iconSize={24} />
                </View>
                <Text variant="small" center numberOfLines={2} style={styles.name}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10, paddingHorizontal: 16, paddingTop: 16 },
  item: { width: TILE + 4, gap: 6, alignItems: 'center' },
  tile: { width: TILE, height: TILE, padding: 4, borderWidth: 1, overflow: 'hidden' },
  every: { alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  pressed: { opacity: 0.8 },
});
