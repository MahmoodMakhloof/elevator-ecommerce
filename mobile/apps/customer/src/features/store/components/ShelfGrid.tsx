/**
 * The parts of one place of the lift as pictures, three in a row: each opens its shelf. The twin of the site's
 * components/category/ShelfTile.tsx.
 */

import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { Card, listSeparator, localizedName, shelfPicture, Text, useI18n, useTheme, type storeApi } from '@montra/core';
import { ProductImage } from './ProductImage';

const GAP = 8;

export const openShelf = (idOrSlug: string) => router.push({ pathname: '/shop/category/[id]', params: { id: idOrSlug } });

export function ShelfGrid({ shelves, inset = 16 }: { shelves: storeApi.StoreCategory[]; /** What the screen leaves at each side. */ inset?: number }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - inset * 2 - GAP * 2) / 3);
  return (
    <View style={styles.grid}>
      {shelves.map((s) => {
        const name = localizedName(s, locale);
        const count = s._count?.items === undefined ? '' : t('store.home.productCount', { count: s._count.items });
        return (
          <Card key={s.id} padded={false} onPress={() => openShelf(s.id)} accessibilityLabel={count ? `${name}${listSeparator()}${count}` : name} style={{ width: cell }}>
            <View style={[styles.photo, { height: cell * 0.82, backgroundColor: theme.colors.photo }]}>
              <ProductImage uri={shelfPicture(s.image)} iconSize={28} />
            </View>
            <View style={styles.words}>
              <Text variant="label" center numberOfLines={2} style={styles.name}>
                {name}
              </Text>
              <Text variant="small" tone="muted" center numberOfLines={1} style={styles.count}>
                {count}
              </Text>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  photo: { padding: 6 },
  words: { flexGrow: 1, minHeight: 68, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8, justifyContent: 'space-between' },
  name: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  count: { fontSize: 12, lineHeight: 18 },
});
