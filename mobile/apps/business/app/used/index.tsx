/**
 * OWNER: agent "USED-MARKET". سوق المستعمل — the home of the used market, with
 * two equal paths at the top: «اشترِ مستعملًا» (browse, search, filters; guests
 * too) and «بِع قطعتك» (list a part, my listings with status and contacts,
 * buyer requests). The listings start on the first screen: the paths, the search
 * with its filters, the categories and one strip of the side's own screens, then them.
 *   buy  → /used/[id], /used/favorites, /used/wanted (mine), /used/contacts
 *   sell → /used/new, /used/mine (?status=), /used/wanted (matching)
 * `?side=sell` opens the sell side (links from the business app, notices).
 * Same file in the customer and business apps.
 */
import { useCallback, useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import {
  Button,
  Chip,
  CountryPicker,
  EmptyState,
  ErrorState,
  Icon,
  Input,
  ListSkeleton,
  Modal,
  Screen,
  SearchField,
  SectionHeader,
  Text,
  normalizeDigits,
  useApi,
  useCountries,
  useI18n,
  usePagedList,
  useSession,
  useTheme,
  usedApi,
} from '@montra/core';
import { ListingCard, UsedLinks, UsedSideSwitch, useCategoryName, useUsedCategories, type UsedSide } from '../../src/features/used/kit';
import { useUsedGate } from '../../src/features/used/gate';

type Sort = 'newest' | 'priceAsc' | 'priceDesc';
const SORTS: Sort[] = ['newest', 'priceAsc', 'priceDesc'];

interface Filters {
  condition?: usedApi.UsedCondition;
  countryCode: string | null;
  min?: number;
  max?: number;
  sort: Sort;
}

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

/** «اشترِ مستعملًا»: search + filters over the live listings; the buyer's own screens in a strip. */
function BuySide({ side, setSide, go }: SideProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  const home = user?.countryCode ?? null;
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const cats = useUsedCategories();
  const catName = useCategoryName();
  const [filters, setFilters] = useState<Filters>({ countryCode: home, sort: 'newest' });
  const [sheet, setSheet] = useState(false);

  const list = usePagedList(
    (page, signal) =>
      usedApi.browse(
        {
          q: query || undefined,
          categoryId,
          condition: filters.condition,
          countryCode: filters.countryCode ?? undefined,
          minPrice: filters.min,
          maxPrice: filters.max,
          sort: filters.sort,
          page,
          limit: 20,
        },
        signal,
      ),
    [query, categoryId, filters],
  );

  const active = [filters.condition, filters.min, filters.max, filters.sort !== 'newest' ? filters.sort : undefined, filters.countryCode !== home ? 'country' : undefined].filter((x) => x !== undefined).length;

  const header = (
    <View style={styles.header}>
      <UsedSideSwitch value={side} onChange={setSide} />
      <View style={styles.searchRow}>
        <SearchField
          value={q}
          onChangeText={(v: string) => {
            setQ(v);
            if (!v) setQuery('');
          }}
          onSubmitEditing={() => setQuery(q.trim())}
          placeholder={t('used.hub.search')}
          clearLabel={t('used.hub.clear')}
          containerStyle={[styles.flex, { borderWidth: 1, borderColor: c.borderStrong }]}
        />
        <Pressable
          onPress={() => setSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={active ? t('used.hub.filtersOn', { count: active }) : t('used.hub.filters')}
          style={({ pressed }) => [
            styles.filter,
            { borderRadius: theme.radius.md, borderColor: active ? c.action : c.borderStrong, backgroundColor: active ? c.actionSoft : c.card },
            pressed && styles.pressed,
          ]}
        >
          <Icon name="options-outline" size={20} color={active ? c.actionText : c.text} />
          {active ? (
            <Text variant="label" tabular style={{ color: c.actionText }}>
              {String(active)}
            </Text>
          ) : null}
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row}>
        <Chip label={t('used.hub.allKinds')} selected={!categoryId} onPress={() => setCategoryId(undefined)} />
        {(cats.data ?? []).map((x) => (
          <Chip key={x.id} label={catName(x)} selected={categoryId === x.id} onPress={() => setCategoryId(categoryId === x.id ? undefined : x.id)} />
        ))}
      </ScrollView>
      <UsedLinks
        links={[
          { key: 'favorites', icon: 'heart-outline', title: t('used.favorites.title'), onPress: () => go('/used/favorites' as Href) },
          { key: 'wanted', icon: 'megaphone-outline', title: t('used.wanted.title'), hint: t('used.hub.wantedHint'), onPress: () => go({ pathname: '/used/wanted', params: { tab: 'mine' } } as Href) },
          { key: 'contacts', icon: 'chatbubbles-outline', title: t('used.hub.contactsShort'), hint: t('used.contacts.title'), onPress: () => go('/used/contacts' as Href) },
        ]}
      />
      {list.total && (query || categoryId || active) ? (
        <Text variant="caption" tone="muted" tabular>
          {t('used.hub.results', { count: list.total })}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      <FlatList
        contentContainerStyle={styles.list}
        data={list.items}
        keyExtractor={(x: usedApi.Listing) => x.id}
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
        renderItem={({ item }: { item: usedApi.Listing }) => <ListingCard item={item} />}
      />
      {sheet ? (
        <FilterSheet
          value={filters}
          onClose={() => setSheet(false)}
          onApply={(v) => {
            setFilters(v);
            setSheet(false);
          }}
          reset={{ countryCode: home, sort: 'newest' }}
        />
      ) : null}
    </>
  );
}

/** Order, condition, country and price range; nothing changes in the list until «تطبيق». */
function FilterSheet({ value, reset, onApply, onClose }: { value: Filters; reset: Filters; onApply: (v: Filters) => void; onClose: () => void }) {
  const { t } = useI18n();
  const { data: countries } = useCountries();
  const [v, setV] = useState<Filters>(value);
  const [min, setMin] = useState(value.min != null ? String(value.min) : '');
  const [max, setMax] = useState(value.max != null ? String(value.max) : '');
  const num = (text: string) => {
    const n = Number(normalizeDigits(text));
    return text.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  return (
    <Modal
      visible
      onClose={onClose}
      title={t('used.hub.filters')}
      footer={
        <View style={styles.searchRow}>
          <Button label={t('used.hub.apply')} onPress={() => onApply({ ...v, min: num(min), max: num(max) })} style={styles.flex} />
          <Button label={t('used.hub.clear')} variant="ghost" onPress={() => onApply(reset)} />
        </View>
      }
    >
      <View style={styles.sheet}>
        <View style={styles.wrap}>
          {SORTS.map((s) => (
            <Chip key={s} label={t(`used.hub.sort.${s}`)} selected={v.sort === s} onPress={() => setV({ ...v, sort: s })} />
          ))}
        </View>
        <View style={styles.group}>
          <Text variant="label">{t('used.form.condition')}</Text>
          <View style={styles.wrap}>
            <Chip label={t('used.hub.allConditions')} selected={!v.condition} onPress={() => setV({ ...v, condition: undefined })} />
            {usedApi.USED_CONDITIONS.map((x) => (
              <Chip key={x} label={t(`used.condition.${x}`)} selected={v.condition === x} onPress={() => setV({ ...v, condition: v.condition === x ? undefined : x })} />
            ))}
          </View>
        </View>
        <View style={styles.searchRow}>
          <Input containerStyle={styles.flex} label={t('used.hub.minPrice')} value={min} onChangeText={setMin} keyboardType="numeric" ltr />
          <Input containerStyle={styles.flex} label={t('used.hub.maxPrice')} value={max} onChangeText={setMax} keyboardType="numeric" ltr />
        </View>
        {countries ? <CountryPicker countries={countries} value={v.countryCode} onChange={(code: string | null) => setV({ ...v, countryCode: code })} label={t('used.hub.country')} /> : null}
      </View>
    </Modal>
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row}>
          {SELL_STATUSES.filter((s) => counts[s]).map((s) => (
            <Chip key={s} label={`${t(`used.status.${s}`)} ${counts[s]}`} onPress={() => go({ pathname: '/used/mine', params: { status: s } } as Href)} />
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
          { key: 'mine', icon: 'pricetags-outline', title: total ? `${t('used.mine.title')} ${total}` : t('used.mine.title'), onPress: () => go('/used/mine' as Href) },
          { key: 'requests', icon: 'megaphone-outline', title: t('used.sell.buyersWanted'), hint: t('used.sell.buyersWantedHint'), onPress: () => go({ pathname: '/used/wanted', params: { tab: 'matching' } } as Href) },
        ]}
      />
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1 },
  header: { gap: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  filter: { minWidth: 48, height: 48, paddingHorizontal: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  bleed: { marginHorizontal: -16 },
  row: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  sheet: { gap: 16 },
  group: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
});
