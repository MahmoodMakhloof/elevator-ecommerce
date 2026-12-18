/**
 * OWNER: agent "PROVIDERS". Directory of verified technicians and companies
 * (GET /providers): filters by service, region (the user's country), brand,
 * rating and kind; ranked by the server. CTA «اطلب فني» posts a job to all
 * matching providers. Guests browse freely; contact needs sign-in.
 * Installation and maintenance shortcuts open the same request with the service
 * pre-selected: Montra does not install or maintain elevators itself (owner
 * decision 2026-12-06); the managed booking takes no new requests.
 */

import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Button, Card, Chip, EmptyState, ErrorState, Input, ListSkeleton, Screen, servicesApi, Text, useI18n, usePagedList, useSession, useTheme, useMarketCopy } from '@montra/core';
import { CategoryPicker } from '../../src/features/services/CategoryPicker';
import { ProviderRow } from '../../src/features/services/ProviderRow';
import { RegionChips } from '../../src/features/services/RegionChips';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';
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
  const filterCount = [categoryId, regionId, brand, topRated, companies].filter(Boolean).length;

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

  const header = (
    <View style={[styles.gap, { padding: theme.spacing.lg }]}>
      <Text tone="muted">{mt('services.directory.intro')}</Text>
      {/* One primary action; installation / maintenance (same open-market request, service pre-selected;
          owner decision 2026-12-06: Montra does not do the work) and «طلباتي» are secondary. */}
      <Button
        label={t('services.directory.requestCta')}
        icon="construct-outline"
        variant="electric"
        fullWidth
        onPress={() => router.push('/technicians/request')}
      />
      <View style={styles.row}>
        <Button
          label={t('projects.hub.requestInstall')}
          size="sm"
          variant="outline"
          icon="construct-outline"
          style={styles.flex}
          onPress={() => router.push(technicianRequestHref({ service: 'installation' }))}
        />
        <Button
          label={t('projects.hub.requestMaintenance')}
          size="sm"
          variant="outline"
          icon="build-outline"
          style={styles.flex}
          onPress={() => router.push(technicianRequestHref({ service: 'maintenance' }))}
        />
        <Button
          label={t('services.directory.myJobs')}
          size="sm"
          variant="ghost"
          style={styles.flex}
          onPress={() => {
            if (requireAuth('/technicians/jobs')) router.push('/technicians/jobs');
          }}
        />
      </View>
      <View style={[styles.row, styles.center]}>
        <Input
          placeholder={t('services.directory.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => setQuery(search.trim())}
          onBlur={() => setQuery(search.trim())}
          returnKeyType="search"
          accessibilityLabel={t('services.directory.searchPlaceholder')}
          containerStyle={styles.flex}
        />
        <Chip
          label={filterCount ? `${t('services.directory.filters')} (${filterCount})` : t('services.directory.filters')}
          icon="options-outline"
          selected={showFilters}
          onPress={() => setShowFilters((v) => !v)}
        />
      </View>
      {showFilters ? (
        <View style={styles.gap}>
          <Input
            label={t('services.directory.brand')}
            placeholder={t('services.directory.brandPlaceholder')}
            value={brandText}
            onChangeText={setBrandText}
            onSubmitEditing={() => setBrand(brandText.trim())}
            onBlur={() => setBrand(brandText.trim())}
            returnKeyType="search"
          />
          <CategoryPicker
            compact
            countryCode={countryCode}
            selected={categoryId ? [categoryId] : []}
            onToggle={(id) => setCategoryId((v) => (v === id ? null : id))}
            allLabel={t('services.directory.allServices')}
            onAll={() => setCategoryId(null)}
          />
          <RegionChips countryCode={countryCode} value={regionId} onChange={setRegionId} allowAll />
          <View style={styles.chipsWrap}>
            <Chip label={t('services.directory.minRating')} icon="star-outline" selected={topRated} onPress={() => setTopRated((v) => !v)} />
            <Chip label={t('services.directory.companiesOnly')} icon="business-outline" selected={companies} onPress={() => setCompanies((v) => !v)} />
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('services.screens.directory') }} />
      {list.error && !list.items.length ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={header}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm }}>
              <ProviderRow provider={item} onPress={() => router.push({ pathname: '/technicians/[id]', params: { id: item.id } })} />
            </View>
          )}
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
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  center: { alignItems: 'center' },
  chips: { gap: 8, paddingVertical: 2 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
