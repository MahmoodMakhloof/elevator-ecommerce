/**
 * OWNER: agent "business-trader" — «طلبات عرض سعر»: the full open-market list, tabs
 * new/offered/closed/history (marketApi.traderInbox), stats, polling.
 *
 * Reached from «الصندوق» (type filter → full list); the new ones also appear in the
 * unified inbox. Polls every 30 s while focused and the app is in the foreground
 * (usePolling pauses in the background), refreshes silently when coming back from
 * a request. A trader with no categories gets a banner: without them nothing arrives.
 * Lives outside the trader tab group, so it guards the mode itself.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { Button, EmptyState, ErrorState, Icon, Loading, marketApi, Screen, SegmentedTabs, Stars, Text, type InboxItem, type InboxTab, type TraderMarketStats, useI18n, usePagedList, usePolling, useTheme } from '@montra/core';
import { InboxRow } from '../../src/features/trader/market/InboxRow';
import { DenseRowSkeleton } from '../../src/features/business/dense/DenseRow';
import { Enter } from '../../src/features/business/dense/Enter';
import { radii, shadow, space } from '../../src/features/business/dense/tokens';
import { UsageMeter } from '../../src/features/trader/market/UsageMeter';
import { useModeGuard } from '../../src/lib/mode';

const POLL_MS = 30_000;
const PAGE_SIZE = 20;

export default function TraderMarketRoute() {
  const redirect = useModeGuard('trader');
  return redirect ?? <TraderMarketScreen />;
}

function TraderMarketScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [tab, setTab] = useState<InboxTab>('new');
  const [focused, setFocused] = useState(true);
  const [hasCategories, setHasCategories] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const [stats, setStats] = useState<TraderMarketStats | null>(null);

  // Per-tab totals when the backend sends them (optional `counts`); else the unseen count on «جديدة».
  const [counts, setCounts] = useState<Partial<Record<InboxTab, number>> | null>(null);
  const list = usePagedList<InboxItem>(
    (page) =>
      marketApi.traderInbox({ tab, page, limit: PAGE_SIZE }).then((res) => {
        if (res.counts) setCounts(res.counts);
        return res;
      }),
    [tab],
  );

  // Categories decide what reaches the trader; re-check on focus (they may have just saved settings).
  const checkCategories = useCallback(() => {
    marketApi
      .getTraderCategories()
      .then((c) => setHasCategories(c.length > 0))
      .catch(() => undefined);
  }, []);

  // Coming back from a request (offer sent, declined…) should show it moved
  // tabs; the very first focus is covered by the initial load.
  const silentRefresh = useRef(list.silentRefresh);
  silentRefresh.current = list.silentRefresh;
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      checkCategories();
      marketApi
        .traderStats()
        .then(setStats)
        .catch(() => undefined);
      if (firstFocus.current) firstFocus.current = false;
      else void silentRefresh.current();
      return () => setFocused(false);
    }, [checkCategories]),
  );
  // Ended requests and past offers do not change: poll only the live tabs.
  usePolling(list.silentRefresh, POLL_MS, focused && (tab === 'new' || tab === 'offered'));

  useEffect(() => {
    if (tab === 'new' && !list.loading) setUnseen(list.items.filter((i) => !i.seen).length);
  }, [tab, list.items, list.loading]);

  const openRequest = useCallback((id: string) => {
    // Optimistically clear the highlight; the server marks it seen on open.
    list.setItems((prev) => prev.map((i) => (i.id === id ? { ...i, seen: true } : i)));
    // The detail does not say whether the customer took my number; the list does (shows «هل تمت الصفقة؟»).
    const contacted = list.items.find((i) => i.id === id)?.myOffer?.contacted === true;
    router.push({ pathname: '/trader/request/[id]', params: contacted ? { id, contacted: '1' } : { id } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.items]);

  const header = (
    <Stack.Screen
      options={{
        title: t('trader.screens.market'),
        headerRight: () => (
          <Pressable
            onPress={() => router.push('/trader/market-settings')}
            accessibilityRole="button"
            accessibilityLabel={t('trader.market.settings')}
            hitSlop={8}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginEnd: 4 }}
          >
            <Icon name="options-outline" size={24} color={theme.colors.text} />
          </Pressable>
        ),
      }}
    />
  );

  const banner = !hasCategories ? (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.warningSoft,
        borderWidth: 1,
        borderColor: theme.colors.warning,
      }}
      accessibilityRole="alert"
    >
      <Text variant="bodyStrong">{t('trader.market.noCategoriesTitle')}</Text>
      <Text variant="caption">{t('trader.market.noCategoriesBody')}</Text>
      <Button label={t('trader.market.chooseCategories')} size="sm" onPress={() => router.push('/trader/market-settings')} style={{ alignSelf: 'flex-start' }} />
    </View>
  ) : null;

  const top = (
    <View style={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md }}>
      {banner}
      {/* Profit switch (phase ≠ OPEN): «استخدمت ٧ من ٢٠ عرضًا هذا الشهر» → plan / subscription. */}
      <UsageMeter />
      {stats ? (
        // v2 stat tiles: card radius 16, shadow-1; three per row so every label fits at 360 px.
        <View style={styles.tiles}>
          {[
            { label: t('trader.market.statsOffers'), value: String(stats.offersSent) },
            { label: t('trader.market.statsResponse'), value: stats.responseRate == null ? '—' : `${stats.responseRate}%` },
            { label: t('trader.market.statsContacted'), value: String(stats.contacted) },
            ...(stats.confirmedDeals ? [{ label: t('trader.market.statsDeals'), value: String(stats.confirmedDeals) }] : []),
          ].map((x) => (
            <View key={x.label} style={[styles.tile, { backgroundColor: theme.colors.card }, shadow(1, theme.colors.ink)]}>
              <Text variant="small" numberOfLines={2}>
                {x.label}
              </Text>
              <Text variant="bodyStrong" tabular>
                {x.value}
              </Text>
            </View>
          ))}
          <View style={[styles.tile, { backgroundColor: theme.colors.card }, shadow(1, theme.colors.ink)]}>
            <Text variant="small" numberOfLines={2}>
              {t('trader.market.statsRating')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text variant="bodyStrong">{stats.ratingCount ? stats.rating.toFixed(1) : '—'}</Text>
              {stats.ratingCount ? <Stars rating={stats.rating} size={10} /> : null}
            </View>
            <Text variant="small">{t('trader.market.ratingCount', { count: stats.ratingCount })}</Text>
          </View>
        </View>
      ) : null}
      <Button
        label={t('trader.monthReport.link')}
        variant="outline"
        size="sm"
        icon="stats-chart-outline"
        onPress={() => router.push('/trader/market-report')}
        style={{ alignSelf: 'flex-start' }}
      />
      <SegmentedTabs<InboxTab>
        value={tab}
        onChange={setTab}
        options={([
          ['new', t('trader.market.tabNew')],
          ['offered', t('trader.market.tabOffered')],
          ['closed', t('trader.market.tabClosed')],
          ['history', t('trader.market.tabHistory')],
        ] as const).map(([key, label]) => {
          const count = counts?.[key];
          return { key, label: count !== undefined ? `${label} · ${count}` : label, badge: key === 'new' && count === undefined ? unseen : undefined };
        })}
      />
    </View>
  );

  let body;
  if (list.loading) body = <DenseRowSkeleton label={t('common.a11y.loading')} />;
  else if (list.error) body = <ErrorState error={list.error} onRetry={() => void list.reload()} />;
  else
    body = (
      <FlatList
        data={list.items}
        keyExtractor={(i: InboxItem) => i.id}
        renderItem={({ item, index }: { item: InboxItem; index: number }) => (
          <Enter index={index}>
            <InboxRow item={item} onPress={openRequest} />
          </Enter>
        )}
        contentContainerStyle={{ paddingTop: theme.spacing.md, flexGrow: 1 }}
        refreshControl={
          <RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />
        }
        onEndReached={() => void list.loadMore()}
        onEndReachedThreshold={0.4}
        initialNumToRender={8}
        windowSize={7}
        removeClippedSubviews
        ListFooterComponent={list.loadingMore ? <Loading inline /> : null}
        ListEmptyComponent={
          tab === 'new' ? (
            <EmptyState
              icon="flash-outline"
              title={t('trader.market.emptyNew')}
              message={t('trader.market.emptyNewHint')}
              action={{ label: t('trader.market.settings'), onPress: () => router.push('/trader/market-settings'), variant: 'outline', icon: 'options-outline' }}
            />
          ) : tab === 'offered' ? (
            <EmptyState
              icon="pricetags-outline"
              title={t('trader.market.emptyOffered')}
              message={t('trader.market.emptyOfferedHint')}
              action={{ label: t('trader.market.emptyOfferedAction'), onPress: () => setTab('new'), variant: 'outline', icon: 'flash-outline' }}
            />
          ) : (
            <EmptyState
              icon="time-outline"
              title={t(tab === 'closed' ? 'trader.market.emptyClosed' : 'trader.market.emptyHistory')}
              action={{ label: t('trader.market.emptyOfferedAction'), onPress: () => setTab('new'), variant: 'outline', icon: 'flash-outline' }}
            />
          )
        }
      />
    );

  return (
    <Screen padded={false}>
      {header}
      {top}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s8 },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, padding: space.s12, gap: space.s4, borderRadius: radii.card },
});
