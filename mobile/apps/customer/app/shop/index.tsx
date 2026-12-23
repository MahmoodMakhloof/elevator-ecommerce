/**
 * OWNER: agent "customer-store" — Store home («المتجر», docs/UX_IA.md §1). Products first:
 * the search (with the assistant beside it) stays under the title, then the categories in one
 * row, the filters, and the catalogue in the recommended order. Until the customer asks for
 * more («عرض كل المنتجات» or any filter) the grid stops at ten, and under it come the brands,
 * "request a part instead", the buyer's store pages and the trader invite.
 *
 * Independent loads (categories, products, brands), so one slow or failing call never blanks
 * the screen.
 */

import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Button, EmptyState, Screen, SectionHeader, storeApi, useApi, useI18n, useTheme } from '@montra/core';
import { HomeSearch } from '../../src/features/home/HomeSearch';
import { BrandChip } from '../../src/features/store/components/BrandChip';
import { CartButton } from '../../src/features/store/components/CartButton';
import { CatalogFilters, DEFAULT_FILTERS, filterQuery, isFiltered, type CatalogFilterValue } from '../../src/features/store/components/CatalogFilters';
import { CategoryStrip } from '../../src/features/store/components/CategoryStrip';
import { ItemGrid } from '../../src/features/store/components/ItemGrid';
import { RequestPartCta } from '../../src/features/store/components/RequestPartCta';
import { ShopLinks } from '../../src/features/store/components/ShopLinks';
import { usePagedItems } from '../../src/features/store/hooks/usePagedItems';
import { useStoreAvailability } from '../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../src/features/store/availability/StoreUnavailableBanner';
import { InviteTraderCard } from '../../src/features/growth/InviteTraderCard';

/** Products on the store's home before «عرض كل المنتجات». */
const FIRST = 10;

export default function StoreHomeScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const categories = useApi((signal) => storeApi.listCategories(signal), []);
  const brands = useApi((signal) => storeApi.listBrands(signal), []);
  const [filters, setFilters] = useState<CatalogFilterValue>(DEFAULT_FILTERS);
  const [all, setAll] = useState(false);
  const query = useMemo(() => filterQuery(filters), [filters]);
  const paged = usePagedItems(query);
  // Outside store countries the catalogue stays browsable, purchases go to the open market.
  const store = useStoreAvailability();

  const top = (categories.data ?? []).filter((c) => !c.parentId && c.isActive !== false);
  const topBrands = (brands.data ?? []).slice(0, 12);

  const header = (
    <View>
      {!store.available ? (
        <View style={styles.banner}>
          <StoreUnavailableBanner />
        </View>
      ) : null}
      <CategoryStrip categories={top} loading={categories.loading} />
      <CatalogFilters value={filters} onChange={setFilters} />
    </View>
  );

  const footer = (
    <View style={styles.sections}>
      {paged.total > FIRST ? <Button label={t('store.home.showAll')} variant="outline" onPress={() => setAll(true)} fullWidth /> : null}

      {topBrands.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('store.home.brands')} action={{ label: t('common.seeAll'), onPress: () => router.push('/shop/brands') }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.brands}>
            {topBrands.map((b) => (
              <BrandChip key={b.id} brand={b} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <RequestPartCta />

      <View style={styles.section}>
        <SectionHeader title={t('store.home.myStore')} />
        <ShopLinks />
      </View>

      <InviteTraderCard />
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('nav.sections.store.title'), headerRight: () => <CartButton /> }} />
      <View style={[styles.search, { backgroundColor: theme.colors.card, borderBottomColor: theme.colors.divider }]}>
        <HomeSearch />
      </View>
      <ItemGrid
        paged={paged}
        header={header}
        limit={all || isFiltered(filters) ? undefined : FIRST}
        footer={footer}
        onRefresh={() => {
          void categories.refresh();
          void brands.refresh();
        }}
        empty={
          <View style={styles.empty}>
            <EmptyState icon="cube-outline" title={t('store.category.empty')} message={filters.inStock ? t('store.category.emptyInStock') : undefined} />
            {isFiltered(filters) ? <RequestPartCta compact /> : null}
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  banner: { paddingHorizontal: 16, paddingTop: 16 },
  sections: { paddingHorizontal: 16, paddingTop: 4, gap: 24 },
  section: { gap: 12 },
  // The strip runs edge to edge, with room for the cards' shadow.
  bleed: { marginHorizontal: -16 },
  brands: { gap: 12, paddingHorizontal: 16, paddingVertical: 4 },
  empty: { padding: 16, gap: 16 },
});
