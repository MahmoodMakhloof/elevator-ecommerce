/**
 * OWNER: agent "customer-store" — Items of one brand.
 * Params: `id` brand slug (the web's /brands/<slug>; the API filters items by slug).
 *
 * A brand page reads as a range (6 hp, 7.5 hp, 9 hp…), so the server lists it
 * by name and the sort chips are hidden; "in stock" still applies.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { assetUrl, EmptyState, Screen, storeApi, Text, useApi, useI18n } from '@montra/core';
import { CartButton } from '../../../src/features/store/components/CartButton';
import { CatalogFilters, DEFAULT_FILTERS, type CatalogFilterValue } from '../../../src/features/store/components/CatalogFilters';
import { ItemGrid } from '../../../src/features/store/components/ItemGrid';
import { ProductImage } from '../../../src/features/store/components/ProductImage';
import { RequestPartCta } from '../../../src/features/store/components/RequestPartCta';
import { usePagedItems } from '../../../src/features/store/hooks/usePagedItems';
import { productDescription, productName } from '../../../src/features/store/lib/format';

export default function ShopBrandIdScreen() {
  const { t, locale } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const slug = String(id ?? '');
  const brand = useApi((signal) => storeApi.getBrand(slug, signal), [slug], { enabled: !!slug });
  const [filters, setFilters] = useState<CatalogFilterValue>(DEFAULT_FILTERS);
  const query = useMemo(() => ({ brand: slug, inStock: filters.inStock }), [slug, filters.inStock]);
  const paged = usePagedItems(query, !!slug);

  const b = brand.data;
  const name = (b && productName(b, locale)) || t('store.screens.brand');
  const about = b ? productDescription(b, locale) : '';

  const header = (
    <View>
      {b ? (
        <View style={styles.hero}>
          <ProductImage uri={assetUrl(b.logo)} size={64} accessibilityLabel={name} />
          <View style={styles.flex}>
            <Text variant="heading" accessibilityRole="header">
              {name}
            </Text>
            {b.country ? <Text variant="caption">{b.country}</Text> : null}
            <Text variant="caption">{t('store.home.productCount', { count: b.productCount ?? paged.total })}</Text>
          </View>
        </View>
      ) : null}
      {about ? (
        <Text variant="body" style={styles.about} numberOfLines={6}>
          {about}
        </Text>
      ) : null}
      <CatalogFilters value={filters} onChange={setFilters} showSort={false} showBrand={false} />
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: name, headerRight: () => <CartButton /> }} />
      <ItemGrid
        paged={paged}
        header={header}
        empty={
          <View style={styles.empty}>
            <EmptyState icon="cube-outline" title={t('store.category.empty')} />
            <RequestPartCta compact />
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  flex: { flex: 1, gap: 2 },
  about: { paddingHorizontal: 16, paddingBottom: 8 },
  empty: { flex: 1, padding: 16, gap: 16 },
});
