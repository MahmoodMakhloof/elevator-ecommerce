/**
 * OWNER: agent "USED-MARKET". سوق المستعمل — the home of the used market, with
 * two equal paths at the top: «اشترِ مستعملًا» (browse, search, filters; guests
 * too) and «بِع قطعتك» (list a part, my listings with status and contacts,
 * buyer requests). Every used screen is one tap from here:
 *   buy  → /used/[id], /used/favorites, /used/wanted (mine), /used/contacts
 *   sell → /used/new, /used/mine (?status=), /used/wanted (matching)
 * `?side=sell` opens the sell side (links from the business app, notices).
 * Same file in the customer and business apps.
 */
import { useCallback, useState, type ReactNode } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import {
  Button,
  Chip,
  CountryPicker,
  EmptyState,
  ErrorState,
  Input,
  ListSkeleton,
  Screen,
  SectionHeader,
  Text,
  normalizeDigits,
  useApi,
  useCountries,
  useI18n,
  usePagedList,
  useSession,
  usedApi,
} from '@montra/core';
import { ListingCard, UsedLinks, UsedSideSwitch, useCategoryName, useUsedCategories, type UsedSide } from '../../src/features/used/kit';
import { useUsedGate } from '../../src/features/used/gate';

type Sort = 'newest' | 'priceAsc' | 'priceDesc';

/** Status shortcuts on the sell side (each opens «إعلاناتي» filtered). */
const SELL_STATUSES: usedApi.ListingStatus[] = ['ACTIVE', 'PENDING_REVIEW', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED'];

export default function UsedHomeScreen() {
  const { t } = useI18n();
  const gate = useUsedGate();
  const params = useLocalSearchParams<{ side?: string }>();
  const [side, setSide] = useState<UsedSide>(params.side === 'sell' ? 'sell' : 'buy');

  const go = (href: Href) => {
    if (!gate()) return;
    router.push(href);
  };

  return (
    <Screen
      padded={false}
      edges={side === 'sell' ? ['bottom'] : []}
      footer={side === 'sell' ? <Button label={t('used.hub.new')} icon="add" fullWidth onPress={() => go('/used/new' as Href)} /> : undefined}
    >
      <Stack.Screen options={{ title: t('used.hub.title') }} />
      {side === 'buy' ? <BuySide side={side} setSide={setSide} go={go} /> : <SellSide side={side} setSide={setSide} go={go} />}
    </Screen>
  );
}

interface SideProps {
  side: UsedSide;
  setSide: (s: UsedSide) => void;
  go: (href: Href) => void;
}

/** «اشترِ مستعملًا»: search + filters over the live listings; the buyer's own screens on top. */
function BuySide({ side, setSide, go }: SideProps) {
  const { t } = useI18n();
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

  const num = (v: string) => {
    const n = Number(normalizeDigits(v));
    return v.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  const activeFilters = [condition, price.min, price.max, sort !== 'newest' ? sort : undefined].filter((x) => x !== undefined).length;

  const header = (
    <View style={styles.header}>
      <UsedSideSwitch value={side} onChange={setSide} />
      <UsedLinks
        links={[
          { key: 'favorites', icon: 'heart-outline', title: t('used.favorites.title'), onPress: () => go('/used/favorites' as Href) },
          { key: 'wanted', icon: 'megaphone-outline', title: t('used.wanted.title'), subtitle: t('used.hub.wantedHint'), onPress: () => go({ pathname: '/used/wanted', params: { tab: 'mine' } } as Href) },
          { key: 'contacts', icon: 'chatbubbles-outline', title: t('used.contacts.title'), onPress: () => go('/used/contacts' as Href) },
        ]}
      />
      <Input placeholder={t('used.hub.search')} value={q} onChangeText={setQ} onSubmitEditing={() => setQuery(q.trim())} returnKeyType="search" accessibilityLabel={t('used.hub.search')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip label={t('used.hub.allKinds')} selected={!categoryId} onPress={() => setCategoryId(undefined)} />
        {(cats.data ?? []).map((c) => (
          <Chip key={c.id} label={catName(c)} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? undefined : c.id)} />
        ))}
      </ScrollView>
      <View style={styles.between}>
        <Button
          label={activeFilters ? t('used.hub.filtersOn', { count: activeFilters }) : t('used.hub.filters')}
          icon="options-outline"
          size="sm"
          variant="ghost"
          onPress={() => setShowFilters((v) => !v)}
        />
        {list.total ? <Text variant="caption" tone="muted" tabular>{t('used.hub.results', { count: list.total })}</Text> : null}
      </View>
      {showFilters ? (
        <View style={styles.header}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            <Chip label={t('used.hub.allConditions')} selected={!condition} onPress={() => setCondition(undefined)} />
            {usedApi.USED_CONDITIONS.map((c) => (
              <Chip key={c} label={t(`used.condition.${c}`)} selected={condition === c} onPress={() => setCondition(condition === c ? undefined : c)} />
            ))}
          </ScrollView>
          {countries ? <CountryPicker countries={countries} value={countryCode} onChange={setCountryCode} label={t('used.hub.country')} /> : null}
          <View style={styles.rowEnd}>
            <Input containerStyle={styles.flex} label={t('used.hub.minPrice')} value={minPrice} onChangeText={setMinPrice} keyboardType="numeric" ltr />
            <Input containerStyle={styles.flex} label={t('used.hub.maxPrice')} value={maxPrice} onChangeText={setMaxPrice} keyboardType="numeric" ltr />
          </View>
          <Button label={t('used.hub.apply')} size="sm" variant="outline" onPress={() => setPrice({ min: num(minPrice), max: num(maxPrice) })} />
          <View style={styles.row}>
            {(['newest', 'priceAsc', 'priceDesc'] as Sort[]).map((s) => (
              <Chip key={s} label={t(`used.hub.sort.${s}`)} selected={sort === s} onPress={() => setSort(s)} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={list.items}
      keyExtractor={(x) => x.id}
      refreshing={list.refreshing}
      onRefresh={list.refresh}
      onEndReached={() => void list.loadMore()}
      onEndReachedThreshold={0.4}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListEmptyComponent={
        list.loading ? (
          <ListSkeleton />
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : (
          <EmptyState
            icon="search-outline"
            title={t('used.hub.empty')}
            message={t('used.hub.emptyHint')}
            action={{ label: t('used.wanted.new'), icon: 'megaphone-outline', onPress: () => go('/used/wanted/new' as Href) }}
          />
        )
      }
      renderItem={({ item }) => <ListingCard item={item} />}
    />
  );
}

/** «بِع قطعتك»: my listings at a glance (status counts, latest with contacts), buyer requests; «اعرض قطعتك» in the footer. */
function SellSide({ side, setSide, go }: SideProps) {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const mine = useApi((signal) => usedApi.mine({ page: 1, limit: 3 }, signal), [user?.id], { enabled: !!user });
  const { reload } = mine;
  // Back from the form or a listing: show the new state.
  useFocusEffect(
    useCallback(() => {
      if (user) void reload();
    }, [user, reload]),
  );
  const counts = mine.data?.counts ?? {};
  const total = mine.data?.total ?? 0;

  let body: ReactNode;
  if (!user || (mine.data && !total)) {
    body = <EmptyState icon="camera-outline" title={t('used.mine.empty')} message={t('used.mine.emptyHint')} />;
  } else if (mine.loading && !mine.data) {
    body = <ListSkeleton />;
  } else if (mine.error && !mine.data) {
    body = <ErrorState error={mine.error} onRetry={mine.reload} />;
  } else {
    body = (
      <View style={styles.header}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {SELL_STATUSES.filter((s) => counts[s]).map((s) => (
            <Chip key={s} label={`${t(`used.status.${s}`)} (${counts[s]})`} onPress={() => go({ pathname: '/used/mine', params: { status: s } } as Href)} />
          ))}
        </ScrollView>
        <SectionHeader title={t('used.sell.recent')} action={{ label: t('used.sell.seeAll'), onPress: () => go('/used/mine' as Href) }} />
        {mine.data?.items.map((l) => <ListingCard key={l.id} item={l} showStatus sellerView />)}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
      <UsedSideSwitch value={side} onChange={setSide} />
      <UsedLinks
        links={[
          { key: 'mine', icon: 'pricetags-outline', title: t('used.mine.title'), subtitle: total ? t('used.hub.results', { count: total }) : undefined, onPress: () => go('/used/mine' as Href) },
          { key: 'requests', icon: 'megaphone-outline', title: t('used.sell.buyersWanted'), subtitle: t('used.sell.buyersWantedHint'), onPress: () => go({ pathname: '/used/wanted', params: { tab: 'matching' } } as Href) },
        ]}
      />
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1 },
  header: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  rowEnd: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
});
