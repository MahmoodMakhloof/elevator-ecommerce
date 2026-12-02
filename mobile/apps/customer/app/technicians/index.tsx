/**
 * OWNER: agent "PROVIDERS". Directory of verified technicians and companies
 * (GET /providers): filters by service, region (the user's country), brand,
 * rating and kind; ranked by the server. CTA «اطلب فني» posts a job to all
 * matching providers. Guests browse freely; contact needs sign-in.
 */

import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Screen,
  Text,
  servicesApi,
  usePagedList,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { CategoryPicker } from '../../src/features/services/CategoryPicker';
import { ProviderRow } from '../../src/features/services/ProviderRow';
import { RegionChips } from '../../src/features/services/RegionChips';
import { useRequireAuth } from '../../src/lib/auth';

const PAGE = 20;

export default function TechniciansDirectoryScreen() {
  const { t } = useI18n();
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
      <Text tone="muted">{t('services.directory.intro')}</Text>
      <View style={styles.row}>
        <Button
          label={t('services.directory.requestCta')}
          icon="construct-outline"
          variant="electric"
          style={styles.flex}
          onPress={() => router.push('/technicians/request')}
        />
        <Button
          label={t('services.directory.myJobs')}
          variant="outline"
          style={styles.flex}
          onPress={() => {
            if (requireAuth('/technicians/jobs')) router.push('/technicians/jobs');
          }}
        />
      </View>
      <Input
        placeholder={t('services.directory.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={() => setQuery(search.trim())}
        onBlur={() => setQuery(search.trim())}
        returnKeyType="search"
        accessibilityLabel={t('services.directory.searchPlaceholder')}
      />
      <Input
        placeholder={t('services.directory.brandPlaceholder')}
        value={brandText}
        onChangeText={setBrandText}
        onSubmitEditing={() => setBrand(brandText.trim())}
        onBlur={() => setBrand(brandText.trim())}
        returnKeyType="search"
        accessibilityLabel={t('services.directory.brand')}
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
              <Loading />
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
  chips: { gap: 8, paddingVertical: 2 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
