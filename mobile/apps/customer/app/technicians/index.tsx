/**
 * OWNER: agent "PROVIDERS". Directory of verified technicians and companies
 * (GET /providers): filters by service, region (the user's country), brand,
 * rating and kind; ranked by the server. The list is the screen: search and the
 * services above it, the other filters in a sheet, and «اطلب فنيًّا أو شركة» pinned at the
 * bottom (posts a job to all matching providers; the form asks which service).
 * Guests browse freely; contact needs sign-in. Montra does not install or maintain
 * elevators itself (owner decision 2026-12-06).
 */

import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Button, Chip, EmptyState, ErrorState, Icon, Input, ListSkeleton, Modal, Screen, SearchField, servicesApi, Text, useI18n, usePagedList, useSession, useTheme, useMarketCopy } from '@montra/core';
import { CategoryPicker } from '../../src/features/services/CategoryPicker';
import { ProviderRow } from '../../src/features/services/ProviderRow';
import { RegionChips } from '../../src/features/services/RegionChips';
import { useRequireAuth } from '../../src/lib/auth';

const PAGE = 20;

export default function TechniciansDirectoryScreen() {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const theme = useTheme();
  const user = useSession((s) => s.user);
  const requireAuth = useRequireAuth();
  const countryCode = user?.countryCode ?? 'EG';
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [regionId, setRegionId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [brandText, setBrandText] = useState('');
  const [brand, setBrand] = useState('');
  const [topRated, setTopRated] = useState(false);
  const [companies, setCompanies] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const c = theme.colors;
  // The services are chips on the screen; the sheet holds the rest.
  const filterCount = [regionId, brand, topRated, companies].filter(Boolean).length;

  const list = usePagedList(
    (page, signal) =>
      servicesApi.directory(
        {
          page,
          limit: PAGE,
          countryCode,
          categoryId: categoryId ?? undefined,
          regionId: regionId ?? undefined,
          search: query || undefined,
          brand: brand || undefined,
          minRating: topRated ? 4 : undefined,
          kind: companies ? 'COMPANY' : undefined,
        },
        signal,
      ),
    [countryCode, categoryId, regionId, query, brand, topRated, companies],
  );

  const clearFilters = () => {
    setRegionId(null);
    setBrandText('');
    setBrand('');
    setTopRated(false);
    setCompanies(false);
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.search}>
        <SearchField
          value={search}
          onChangeText={(v: string) => {
            setSearch(v);
            if (!v) setQuery('');
          }}
          onSubmitEditing={() => setQuery(search.trim())}
          onBlur={() => setQuery(search.trim())}
          placeholder={t('services.directory.searchPlaceholder')}
          clearLabel={t('services.directory.clear')}
          containerStyle={[styles.flex, { borderWidth: 1, borderColor: c.borderStrong }]}
        />
        <Pressable
          onPress={() => setShowFilters(true)}
          accessibilityRole="button"
          accessibilityLabel={filterCount ? `${t('services.directory.filters')} (${filterCount})` : t('services.directory.filters')}
          style={({ pressed }) => [
            styles.filter,
            { borderRadius: theme.radius.md, borderColor: filterCount ? c.action : c.borderStrong, backgroundColor: filterCount ? c.actionSoft : c.card },
            pressed && styles.pressed,
          ]}
        >
          <Icon name="options-outline" size={20} color={filterCount ? c.actionText : c.text} />
          {filterCount ? (
            <Text variant="label" tabular style={{ color: c.actionText }}>
              {String(filterCount)}
            </Text>
          ) : null}
        </Pressable>
      </View>
      <CategoryPicker
        compact
        countryCode={countryCode}
        selected={categoryId ? [categoryId] : []}
        onToggle={(id) => setCategoryId((v) => (v === id ? null : id))}
        allLabel={t('services.directory.allServices')}
        onAll={() => setCategoryId(null)}
      />
    </View>
  );

  const filters = (
    <Modal
      visible={showFilters}
      onClose={() => setShowFilters(false)}
      title={t('services.directory.filters')}
      footer={
        <View style={styles.row}>
          <Button
            label={t('services.directory.show')}
            style={styles.flex}
            onPress={() => {
              setBrand(brandText.trim());
              setShowFilters(false);
            }}
          />
          {filterCount || brandText ? <Button label={t('services.directory.clear')} variant="ghost" onPress={clearFilters} /> : null}
        </View>
      }
    >
      <View style={styles.sheet}>
        <View style={styles.chipsWrap}>
          <Chip label={t('services.directory.minRating')} icon="star-outline" selected={topRated} onPress={() => setTopRated((v) => !v)} />
          <Chip label={t('services.directory.companiesOnly')} icon="business-outline" selected={companies} onPress={() => setCompanies((v) => !v)} />
        </View>
        <View style={styles.group}>
          <Text variant="label">{t('services.directory.region')}</Text>
          <RegionChips countryCode={countryCode} value={regionId} onChange={setRegionId} allowAll />
        </View>
        <Input
          label={t('services.directory.brand')}
          placeholder={t('services.directory.brandPlaceholder')}
          value={brandText}
          onChangeText={setBrandText}
          onSubmitEditing={() => setBrand(brandText.trim())}
          returnKeyType="search"
        />
      </View>
    </Modal>
  );

  return (
    <Screen
      padded={false}
      edges={['bottom']}
      footer={<Button label={t('services.directory.requestCta')} icon="construct-outline" fullWidth onPress={() => router.push('/technicians/request')} />}
    >
      <Stack.Screen
        options={{
          title: t('services.screens.directory'),
          headerRight: () => (
            <Pressable
              onPress={() => {
                if (requireAuth('/technicians/jobs')) router.push('/technicians/jobs');
              }}
              accessibilityRole="button"
              accessibilityLabel={t('services.directory.myJobs')}
              hitSlop={8}
              style={styles.headerAction}
            >
              <Icon name="clipboard-outline" size={24} color={c.text} />
            </Pressable>
          ),
        }}
      />
      {filters}
      {list.error && !list.items.length ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={header}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => <ProviderRow provider={item} onPress={() => router.push({ pathname: '/technicians/[id]', params: { id: item.id } })} />}
          ListFooterComponent={
            list.items.length ? (
              <Text variant="caption" tone="muted" center>
                {mt('services.directory.intro')}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            list.loading ? (
              <ListSkeleton />
            ) : (
              <EmptyState
                icon="people-outline"
                title={t('services.directory.empty')}
                action={{ label: t('services.directory.emptyAction'), onPress: () => router.push('/technicians/request') }}
              />
            )
          }
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, flexGrow: 1 },
  header: { gap: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filter: { minWidth: 48, height: 48, paddingHorizontal: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pressed: { opacity: 0.85 },
  headerAction: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginEnd: 4 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  sheet: { gap: 16 },
  group: { gap: 8 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
