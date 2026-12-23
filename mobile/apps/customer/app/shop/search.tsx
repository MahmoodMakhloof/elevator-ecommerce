/**
 * OWNER: agent "customer-store" — Catalog search with filters.
 * Params: optional `q` (search text), optional `featured=1` is not needed: an
 * empty query lists the whole catalogue in the recommended order, like the
 * web's /items page.
 *
 * A fault code typed here («E21») shows its meaning above the products (FaultHits).
 *
 * Typing is debounced (400 ms) so a slow 3G link is not flooded with a
 * request per keystroke; submitting searches at once.
 */

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Chip, EmptyState, Screen, Text, useI18n, useTheme } from '@montra/core';
import { CartButton } from '../../src/features/store/components/CartButton';
import { FaultHits } from '../../src/features/store/components/FaultHits';
import { CatalogFilters, DEFAULT_FILTERS, filterQuery, type CatalogFilterValue } from '../../src/features/store/components/CatalogFilters';
import { ItemGrid } from '../../src/features/store/components/ItemGrid';
import { RequestPartCta } from '../../src/features/store/components/RequestPartCta';
import { SearchInput } from '../../src/features/store/components/SearchBar';
import { usePagedItems } from '../../src/features/store/hooks/usePagedItems';

export default function ShopSearchScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const params = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(typeof params.q === 'string' ? params.q : '');
  const [search, setSearch] = useState(text.trim());
  const [filters, setFilters] = useState<CatalogFilterValue>(DEFAULT_FILTERS);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const query = useMemo(() => ({ search: search || undefined, ...filterQuery(filters) }), [search, filters]);
  const paged = usePagedItems(query);

  const header = (
    <View>
      <CatalogFilters value={filters} onChange={setFilters} />
      {paged.didYouMean ? (
        <View style={styles.suggest}>
          <Text variant="caption">{t('store.search.didYouMean')}</Text>
          <Chip
            label={paged.didYouMean}
            onPress={() => {
              setText(paged.didYouMean ?? '');
              setSearch(paged.didYouMean ?? '');
            }}
          />
        </View>
      ) : null}
      {search ? <FaultHits q={search} noProducts={!paged.loading && !paged.error && paged.total === 0} /> : null}
      {search && paged.total > 0 ? (
        <Text variant="caption" style={styles.count}>
          {t('store.search.resultCount', { count: paged.total })}
        </Text>
      ) : null}
    </View>
  );

  const empty = (
    <View style={styles.empty}>
      <EmptyState
        icon="search-outline"
        title={search ? t('store.search.noResults', { q: search }) : t('store.search.emptyCatalog')}
        message={t('store.search.noResultsHint')}
      />
      <RequestPartCta compact />
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.search'), headerRight: () => <CartButton /> }} />
      <View style={[styles.bar, { backgroundColor: theme.colors.card, borderBottomColor: theme.colors.divider }]}>
        <SearchInput value={text} onChangeText={setText} onSubmit={() => setSearch(text.trim())} autoFocus={!params.q} />
      </View>
      <ItemGrid paged={paged} header={header} empty={empty} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  count: { paddingHorizontal: 16, paddingBottom: 8 },
  empty: { flex: 1, padding: 16, gap: 16 },
});
