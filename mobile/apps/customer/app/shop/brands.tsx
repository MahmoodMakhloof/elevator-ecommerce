/**
 * OWNER: agent "customer-store" — All brands (GET /brands/public: active brands
 * with visible products). Fixed-height rows so the list can jump instantly
 * with getItemLayout.
 */

import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { EmptyState, ErrorState, Input, Screen, storeApi, useApi, useI18n, useTheme } from '@montra/core';
import { BRAND_ROW_HEIGHT, BrandRow } from '../../src/features/store/components/BrandChip';
import { ListSkeleton } from '../../src/features/store/components/Skeleton';

export default function ShopBrandsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.listBrands(signal), []);
  const [filter, setFilter] = useState('');

  // Client-side filter: the brand list is short and already loaded.
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = data ?? [];
    if (!q) return list;
    return list.filter((b) => b.name.toLowerCase().includes(q) || (b.nameAr ?? '').includes(q) || b.slug.includes(q));
  }, [data, filter]);

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.brands') }} />
      {loading ? (
        <ListSkeleton rows={8} height={56} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(b: storeApi.StoreBrand) => b.id}
          renderItem={({ item }: { item: storeApi.StoreBrand }) => <BrandRow brand={item} />}
          getItemLayout={(_: unknown, index: number) => ({ length: BRAND_ROW_HEIGHT, offset: BRAND_ROW_HEIGHT * index, index })}
          ListHeaderComponent={
            <View style={styles.filter}>
              <Input value={filter} onChangeText={setFilter} placeholder={t('store.brands.filter')} accessibilityLabel={t('store.brands.filter')} />
            </View>
          }
          ListEmptyComponent={<EmptyState
              icon="pricetags-outline"
              title={t('store.brands.empty')}
              message={t('store.brands.emptyHint')}
              action={{ label: t('store.brands.browse'), onPress: () => router.push('/shop'), variant: 'outline' }}
            />}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filter: { padding: 12 },
  content: { flexGrow: 1, paddingBottom: 24 },
});
