/**
 * OWNER: agent "customer-store" — Store home (was the Store tab; now the «المتجر» section
 * opened from Home, docs/UX_IA.md §1): search entry, categories, featured
 * items, brands, the buyer's store pages, and "request a part instead".
 *
 * Three independent loads (categories, featured, brands) so one slow or
 * failing call never blanks the whole tab; only categories gate the screen.
 */

import { FlatList, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { ErrorState, Screen, SectionHeader, storeApi, Text, useApi, useI18n } from '@montra/core';
import { BrandChip } from '../../src/features/store/components/BrandChip';
import { CartButton } from '../../src/features/store/components/CartButton';
import { CategoryTile } from '../../src/features/store/components/CategoryTile';
import { ItemCard, ITEM_CARD_HEIGHT } from '../../src/features/store/components/ItemCard';
import { usePriceScope } from '../../src/features/store/hooks/usePriceScope';
import { RequestPartCta } from '../../src/features/store/components/RequestPartCta';
import { SearchLauncher } from '../../src/features/store/components/SearchBar';
import { ShopLinks } from '../../src/features/store/components/ShopLinks';
import { ItemGridSkeleton, SkeletonBox } from '../../src/features/store/components/Skeleton';
import { useStoreAvailability } from '../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../src/features/store/availability/StoreUnavailableBanner';
import { InviteTraderCard } from '../../src/features/growth/InviteTraderCard';
import { AssistantFab, FAB_CLEARANCE } from '../../src/components/AssistantFab';

const FEATURED_WIDTH = 168;

export default function StoreHomeScreen() {
  const { t } = useI18n();
  const categories = useApi((signal) => storeApi.listCategories(signal), []);
  // Reloaded when the price scope changes (sign-in / verified pro prices).
  const priceScope = usePriceScope();
  const featured = useApi((signal) => storeApi.listItems({ featured: true, limit: 10 }, signal), [priceScope]);
  const brands = useApi((signal) => storeApi.listBrands(signal), []);
  // Outside store countries the catalogue stays browsable, purchases go to the open market.
  const store = useStoreAvailability();

  const refreshing = categories.refreshing || featured.refreshing || brands.refreshing;
  const refresh = () => {
    void categories.refresh();
    void featured.refresh();
    void brands.refresh();
  };

  const featuredItems = featured.data?.items ?? [];

  return (
    <View style={styles.flex}>
      <Screen scroll refreshing={refreshing} onRefresh={refresh} contentStyle={{ paddingBottom: FAB_CLEARANCE }}>
        <Stack.Screen options={{ title: t('nav.sections.store.title'), headerRight: () => <CartButton /> }} />

        {!store.available ? <StoreUnavailableBanner /> : null}

        <SearchLauncher onPress={() => router.push('/shop/search')} />

        <SectionHeader title={t('store.home.categories')} />
        {categories.loading ? (
          <View style={styles.grid}>
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonBox key={i} height={132} width="30%" style={styles.tileSkeleton} />
            ))}
          </View>
        ) : categories.error ? (
          <ErrorState error={categories.error} onRetry={categories.reload} />
        ) : (categories.data ?? []).length === 0 ? (
          <Text variant="caption">{t('store.home.noCategories')}</Text>
        ) : (
          <View style={styles.grid}>
            {(categories.data ?? []).map((c) => (
              <CategoryTile key={c.id} category={c} />
            ))}
          </View>
        )}

        {featured.loading ? (
          <ItemGridSkeleton rows={1} />
        ) : featuredItems.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title={t('store.home.featured')} action={{ label: t('common.seeAll'), onPress: () => router.push('/shop/search') }} />
            <FlatList
              horizontal
              data={featuredItems}
              keyExtractor={(i: storeApi.StoreItem) => i.id}
              renderItem={({ item }: { item: storeApi.StoreItem }) => (
                <View style={styles.featuredCell}>
                  <ItemCard item={item} />
                </View>
              )}
              getItemLayout={(_: unknown, index: number) => ({ length: FEATURED_WIDTH + 12, offset: (FEATURED_WIDTH + 12) * index, index })}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hList}
            />
          </View>
        ) : null}

        {(brands.data ?? []).length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title={t('store.home.brands')} action={{ label: t('common.seeAll'), onPress: () => router.push('/shop/brands') }} />
            <FlatList
              horizontal
              data={(brands.data ?? []).slice(0, 12)}
              keyExtractor={(b: storeApi.StoreBrand) => b.id}
              renderItem={({ item }: { item: storeApi.StoreBrand }) => <BrandChip brand={item} />}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hList}
            />
          </View>
        ) : null}

        <RequestPartCta />

        <SectionHeader title={t('store.home.myStore')} />
        <ShopLinks />

        <InviteTraderCard />
        {/* Room for the floating assistant button. */}
        <View style={styles.fabSpace} />
      </Screen>
      <AssistantFab />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fabSpace: { height: 56 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tileSkeleton: { flexGrow: 1 },
  section: { gap: 12 },
  // Room for the cards' shadow-1 at the strip's edges.
  hList: { gap: 12, paddingVertical: 4 },
  featuredCell: { width: FEATURED_WIDTH, height: ITEM_CARD_HEIGHT },
});
