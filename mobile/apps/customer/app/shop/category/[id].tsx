/**
 * OWNER: agent "customer-store" — Category listing.
 * Params: `id` category id, or its slug (from a guide or a web link); `facet` optional.
 *
 * A place of the lift shows its parts by picture, then the products of all of them (the items filter includes every
 * descendant server-side). A part shows the lesson that explains it, then its products, narrowed by its own choices
 * (origin, power, size, maker). `facet`: a choice already made, from a product or a link («10-hp»).
 */

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { DetailSkeleton, EmptyState, ErrorState, localizedName, PartGuideCard, Screen, storeApi, useApi, useI18n } from '@montra/core';
import { CartButton } from '../../../src/features/store/components/CartButton';
import { CatalogFilters, DEFAULT_FILTERS, filterQuery, type CatalogFilterValue } from '../../../src/features/store/components/CatalogFilters';
import { ItemGrid } from '../../../src/features/store/components/ItemGrid';
import { RequestPartCta } from '../../../src/features/store/components/RequestPartCta';
import { ShelfGrid } from '../../../src/features/store/components/ShelfGrid';
import { usePagedItems } from '../../../src/features/store/hooks/usePagedItems';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ShopCategoryIdScreen() {
  const { t, locale } = useI18n();
  const { id, facet } = useLocalSearchParams<{ id: string; facet?: string }>();
  const asked = String(id ?? '');
  const category = useApi((signal) => storeApi.getCategory(asked, signal), [asked], { enabled: !!asked });
  // By id the products load at once; by slug they wait for the category.
  const categoryId = category.data?.id ?? (UUID.test(asked) ? asked : '');
  const [filters, setFilters] = useState<CatalogFilterValue>({ ...DEFAULT_FILTERS, choices: facet ? [String(facet)] : [] });

  const query = useMemo(() => ({ categoryId, ...filterQuery(filters) }), [categoryId, filters]);
  const paged = usePagedItems(query, !!categoryId);
  const children = (category.data?.children ?? []).filter((c) => c.isActive !== false);
  const slug = category.data && children.length === 0 ? category.data.slug : undefined;
  // Its choices only add to the screen: without them the products are still there.
  const shelf = useApi((signal) => storeApi.getShelf(slug ?? '', signal), [slug], { enabled: !!slug });
  const title = category.data ? localizedName(category.data, locale) : t('store.screens.category');

  const header = (
    <View>
      <View style={styles.top}>
        {children.length > 0 ? (
          <ShelfGrid shelves={children} />
        ) : (
          <PartGuideCard shelf={category.data?.slug} onOpen={(slug) => router.push({ pathname: '/guides/[slug]', params: { slug } })} />
        )}
      </View>
      <CatalogFilters value={filters} onChange={setFilters} shelf={shelf.data} />
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title, headerRight: () => <CartButton /> }} />
      {category.loading ? <DetailSkeleton /> : null}
      {category.error && !category.data ? <ErrorState error={category.error} onRetry={category.retry} /> : null}
      {category.data ? (
        <ItemGrid
          paged={paged}
          header={header}
          empty={
            <View style={styles.empty}>
              <EmptyState icon="cube-outline" title={t('store.category.empty')} message={filters.inStock ? t('store.category.emptyInStock') : filters.choices.length || filters.brand ? t('store.category.emptyChoices') : undefined} />
              <RequestPartCta compact />
            </View>
          }
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingTop: 16 },
  empty: { flex: 1, padding: 16, gap: 16 },
});
