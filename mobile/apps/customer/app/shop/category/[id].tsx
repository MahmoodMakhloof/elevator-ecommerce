/**
 * OWNER: agent "customer-store" — Category listing (sub-categories + items).
 * Params: `id` category id
 *
 * The items filter includes every descendant category server-side, so a
 * parent shows its children's products; the sub-category chips narrow it.
 */

import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Chip, EmptyState, localizedName, Screen, storeApi, useApi, useI18n } from '@montra/core';
import { CartButton } from '../../../src/features/store/components/CartButton';
import { CatalogFilters, DEFAULT_FILTERS, type CatalogFilterValue } from '../../../src/features/store/components/CatalogFilters';
import { ItemGrid } from '../../../src/features/store/components/ItemGrid';
import { RequestPartCta } from '../../../src/features/store/components/RequestPartCta';
import { usePagedItems } from '../../../src/features/store/hooks/usePagedItems';

export default function ShopCategoryIdScreen() {
  const { t, locale } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const categoryId = String(id ?? '');
  const category = useApi((signal) => storeApi.getCategory(categoryId, signal), [categoryId], { enabled: !!categoryId });
  const [childId, setChildId] = useState<string | null>(null);
  const [filters, setFilters] = useState<CatalogFilterValue>(DEFAULT_FILTERS);

  const query = useMemo(
    () => ({ categoryId: childId ?? categoryId, inStock: filters.inStock, sort: filters.sort }),
    [childId, categoryId, filters],
  );
  const paged = usePagedItems(query, !!categoryId);
  const children = (category.data?.children ?? []).filter((c) => c.isActive !== false);
  const title = category.data ? localizedName(category.data, locale) : t('store.screens.category');

  const header = (
    <View>
      {children.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label={t('store.category.all')} selected={childId === null} onPress={() => setChildId(null)} />
          {children.map((c) => (
            <Chip key={c.id} label={localizedName(c, locale)} selected={childId === c.id} onPress={() => setChildId(c.id)} />
          ))}
        </ScrollView>
      ) : null}
      <CatalogFilters value={filters} onChange={setFilters} />
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title, headerRight: () => <CartButton /> }} />
      <ItemGrid
        paged={paged}
        header={header}
        empty={
          <View style={styles.empty}>
            <EmptyState icon="cube-outline" title={t('store.category.empty')} message={filters.inStock ? t('store.category.emptyInStock') : undefined} />
            <RequestPartCta compact />
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  empty: { flex: 1, padding: 16, gap: 16 },
});
