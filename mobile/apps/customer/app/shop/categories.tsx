/**
 * The whole catalogue the way a lift is: the place first, then its parts, each by its picture (the site's /categories).
 */

import { useRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { DetailSkeleton, EmptyState, ErrorState, localizedName, Screen, SectionHeader, storeApi, useApi, useI18n, useTheme } from '@montra/core';
import { CartButton } from '../../src/features/store/components/CartButton';
import { CategoryStrip } from '../../src/features/store/components/CategoryStrip';
import { openShelf, ShelfGrid } from '../../src/features/store/components/ShelfGrid';

export default function ShopCategoriesScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.listCategories(signal), []);
  const list = useRef<ScrollView>(null);
  /** Where each place starts in the list. */
  const at = useRef<Record<string, number>>({});
  const places = (data ?? []).filter((c) => !c.parentId && c.isActive !== false);

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.categories'), headerRight: () => <CartButton /> }} />
      {loading ? (
        <DetailSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !places.length ? (
        <EmptyState icon="grid-outline" title={t('store.category.empty')} />
      ) : (
        <ScrollView
          ref={list}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
        >
          <CategoryStrip categories={places} loading={false} onChoose={(c) => list.current?.scrollTo({ y: at.current[c.id] ?? 0, animated: true })} />
          {places.map((p) => {
            const parts = (p.children ?? []).filter((c) => c.isActive !== false);
            if (!parts.length) return null;
            return (
              <View key={p.id} style={styles.place} onLayout={(e) => (at.current[p.id] = e.nativeEvent.layout.y)}>
                <SectionHeader title={localizedName(p, locale)} action={{ label: t('store.home.productCount', { count: p._count?.items ?? 0 }), onPress: () => openShelf(p.id) }} />
                <ShelfGrid shelves={parts} />
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32, gap: 8 },
  place: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },
});
