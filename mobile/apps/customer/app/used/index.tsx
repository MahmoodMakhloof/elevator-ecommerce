/**
 * OWNER: agent "USED-MARKET". سوق المستعمل — browse and search (guests too).
 * Filters: text, kind, condition, country, price range, sort. Links to my
 * listings, saved, contacted sellers, «مطلوب» and the listing form.
 */
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import {
  Button,
  Chip,
  CountryPicker,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Text,
  normalizeDigits,
  useCountries,
  useI18n,
  usePagedList,
  useSession,
  usedApi,
} from '@montra/core';
import { ListingCard, useCategoryName, useUsedCategories } from '../../src/features/used/kit';
import { useUsedGate } from '../../src/features/used/gate';

type Sort = 'newest' | 'priceAsc' | 'priceDesc';

export default function UsedBrowseScreen() {
  const { t } = useI18n();
  const gate = useUsedGate();
  const user = useSession((s) => s.user);
  const { data: countries } = useCountries();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const cats = useUsedCategories();
  const catName = useCategoryName();
  const [condition, setCondition] = useState<usedApi.UsedCondition | undefined>();
  const [countryCode, setCountryCode] = useState<string | null>(user?.countryCode ?? null);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [price, setPrice] = useState<{ min?: number; max?: number }>({});
  const [sort, setSort] = useState<Sort>('newest');
  const [showFilters, setShowFilters] = useState(false);

  const list = usePagedList(
    (page, signal) =>
      usedApi.browse({ q: query || undefined, categoryId, condition, countryCode: countryCode ?? undefined, minPrice: price.min, maxPrice: price.max, sort, page, limit: 20 }, signal),
    [query, categoryId, condition, countryCode, price.min, price.max, sort],
  );

  const go = (path: string) => {
    if (!gate()) return;
    router.push(path as Href);
  };
  const num = (v: string) => {
    const n = Number(normalizeDigits(v));
    return v.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  const header = (
    <View style={styles.header}>
      <Text variant="caption" tone="muted">{t('used.hub.intro')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Button label={t('used.hub.new')} icon="add" size="sm" onPress={() => go('/used/new')} />
        <Button label={t('used.hub.wanted')} icon="search-outline" size="sm" variant="outline" onPress={() => go('/used/wanted')} />
        <Button label={t('used.hub.mine')} size="sm" variant="outline" onPress={() => go('/used/mine')} />
        <Button label={t('used.hub.favorites')} size="sm" variant="outline" icon="heart-outline" onPress={() => go('/used/favorites')} />
        <Button label={t('used.hub.contacts')} size="sm" variant="outline" onPress={() => go('/used/contacts')} />
      </ScrollView>
      <Input placeholder={t('used.hub.search')} value={q} onChangeText={setQ} onSubmitEditing={() => setQuery(q.trim())} returnKeyType="search" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip label={t('used.hub.allKinds')} selected={!categoryId} onPress={() => setCategoryId(undefined)} />
        {(cats.data ?? []).map((c) => (
          <Chip key={c.id} label={catName(c)} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? undefined : c.id)} />
        ))}
      </ScrollView>
      <Button label={t('used.hub.filters')} icon="options-outline" size="sm" variant="ghost" onPress={() => setShowFilters((v) => !v)} />
      {showFilters ? (
        <View style={styles.header}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            <Chip label={t('used.hub.allConditions')} selected={!condition} onPress={() => setCondition(undefined)} />
            {usedApi.USED_CONDITIONS.map((c) => (
              <Chip key={c} label={t(`used.condition.${c}`)} selected={condition === c} onPress={() => setCondition(condition === c ? undefined : c)} />
            ))}
          </ScrollView>
          {countries ? <CountryPicker countries={countries} value={countryCode} onChange={setCountryCode} label={t('used.hub.country')} /> : null}
          <View style={styles.row}>
            <Input containerStyle={styles.flex} label={t('used.hub.minPrice')} value={minPrice} onChangeText={setMinPrice} keyboardType="numeric" ltr />
            <Input containerStyle={styles.flex} label={t('used.hub.maxPrice')} value={maxPrice} onChangeText={setMaxPrice} keyboardType="numeric" ltr />
          </View>
          <Button label={t('used.hub.apply')} size="sm" onPress={() => setPrice({ min: num(minPrice), max: num(maxPrice) })} />
          <View style={styles.row}>
            {(['newest', 'priceAsc', 'priceDesc'] as Sort[]).map((s) => (
              <Chip key={s} label={t(`used.hub.sort.${s}`)} selected={sort === s} onPress={() => setSort(s)} />
            ))}
          </View>
        </View>
      ) : null}
      {list.total ? <Text variant="caption" tone="muted">{t('used.hub.results', { count: list.total })}</Text> : null}
    </View>
  );

  if (list.loading && !list.items.length) return <Loading />;
  if (list.error && !list.items.length) return <ErrorState error={list.error} onRetry={list.reload} />;

  return (
    <>
      <Stack.Screen options={{ title: t('used.hub.title') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={list.items}
        keyExtractor={(x) => x.id}
        refreshing={list.refreshing}
        onRefresh={list.refresh}
        onEndReached={() => void list.loadMore()}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            icon="cube-outline"
            title={t('used.hub.empty')}
            message={t('used.hub.emptyHint')}
            action={{ label: t('used.wanted.new'), onPress: () => go('/used/wanted/new') }}
          />
        }
        renderItem={({ item }) => <ListingCard item={item} />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  header: { gap: 10 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  flex: { flex: 1 },
});
