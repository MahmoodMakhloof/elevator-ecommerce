/**
 * OWNER: agent "business-trader" — Project RFQs open to me.
 *
 * Backend model: suppliers do not submit RFQ offers. The platform builds
 * project offers from live listings (POST /projects/:id/generate-offers is
 * ADMIN-only) and the customer's award creates a project order per supplier.
 * So this lists projects awarded to me (GET /traders/projects/my-projects,
 * paged) with my order's status, and explains how to win more (fresh listings).
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Button, Chip, EmptyState, ErrorState, Loading, Screen, Text, traderApi, useI18n, useTheme } from '@montra/core';
import { ProjectRow } from '../../../src/features/trader/projects/ProjectRow';
import { PROJECT_FILTERS, filterOf, type ProjectFilter } from '../../../src/features/trader/projects/projectLogic';
import { usePagedList } from '../../../src/features/trader/shared/usePagedList';

export default function TraderProjectsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [filter, setFilter] = useState<ProjectFilter>('all');
  const list = usePagedList<traderApi.TraderProject>(
    (page) => traderApi.myProjects({ page, limit: 20 }).then((r) => ({ items: r.data, total: r.total, page: r.page, limit: r.limit })),
    [],
  );
  // Filtering is local over the loaded pages (the API filters by PROJECT status, not my order's).
  const shown = useMemo(() => (filter === 'all' ? list.items : list.items.filter((p) => filterOf(p) === filter)), [list.items, filter]);
  const open = useCallback((id: string) => router.push({ pathname: '/trader/projects/[id]', params: { id } }), []);

  const title = <Stack.Screen options={{ title: t('trader.screens.projects') }} />;
  if (list.loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (list.error) return <Screen padded={false}>{title}<ErrorState error={list.error} onRetry={() => void list.reload()} /></Screen>;

  return (
    <Screen padded={false}>
      {title}
      <FlatList
        data={shown}
        keyExtractor={(p: traderApi.TraderProject) => p.id}
        renderItem={({ item }: { item: traderApi.TraderProject }) => <ProjectRow project={item} onPress={open} />}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        onEndReached={() => void list.loadMore()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={list.loadingMore ? <Loading inline /> : null}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
            <View style={{ gap: theme.spacing.sm, padding: theme.spacing.md, borderRadius: theme.radius.lg, backgroundColor: theme.colors.accent }}>
              <Text variant="caption" style={{ color: theme.colors.accentText }}>
                {t('trader.projects.explainer')}
              </Text>
              <Button label={t('trader.projects.keepListingsFresh')} size="sm" variant="outline" icon="pricetags-outline" onPress={() => router.push('/(trader)/products')} style={{ alignSelf: 'flex-start' }} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
              {PROJECT_FILTERS.map((f) => (
                <Chip key={f} label={t(`trader.projects.filters.${f}`)} selected={filter === f} onPress={() => setFilter(f)} />
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={<EmptyState icon="business-outline" title={t('trader.projects.emptyTitle')} message={t('trader.projects.emptyHint')} />}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
    </Screen>
  );
}
