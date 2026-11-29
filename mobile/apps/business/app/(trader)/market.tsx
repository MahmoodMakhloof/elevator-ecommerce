/**
 * OWNER: agent "business-trader" — Open-market inbox: tabs new/offered (marketApi.traderInbox), polling, badge.
 *
 * The trader's home. Polls every 30 s while the tab is focused and the app is
 * in the foreground (usePolling pauses in the background), refreshes silently
 * when coming back from a request, and shows the unseen count on the tab.
 * A trader with no categories gets a banner: without them nothing arrives.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Tabs, router, useFocusEffect } from 'expo-router';
import {
  Button,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  Screen,
  SegmentedTabs,
  Text,
  marketApi,
  usePolling,
  useI18n,
  useTheme,
  type InboxItem,
  type InboxTab,
} from '@montra/core';
import { InboxRow } from '../../src/features/trader/market/InboxRow';
import { usePagedList } from '../../src/features/trader/shared/usePagedList';

const POLL_MS = 30_000;
const PAGE_SIZE = 20;

export default function TraderMarketScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [tab, setTab] = useState<InboxTab>('new');
  const [focused, setFocused] = useState(true);
  const [hasCategories, setHasCategories] = useState(true);
  const [unseen, setUnseen] = useState(0);

  const list = usePagedList<InboxItem>((page) => marketApi.traderInbox({ tab, page, limit: PAGE_SIZE }), [tab]);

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
      if (firstFocus.current) firstFocus.current = false;
      else void silentRefresh.current();
      return () => setFocused(false);
    }, [checkCategories]),
  );
  usePolling(list.silentRefresh, POLL_MS, focused);

  useEffect(() => {
    if (tab === 'new' && !list.loading) setUnseen(list.items.filter((i) => !i.seen).length);
  }, [tab, list.items, list.loading]);

  const openRequest = useCallback((id: string) => {
    // Optimistically clear the highlight; the server marks it seen on open.
    list.setItems((prev) => prev.map((i) => (i.id === id ? { ...i, seen: true } : i)));
    router.push({ pathname: '/trader/request/[id]', params: { id } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const header = (
    <Tabs.Screen
      options={{
        tabBarBadge: unseen > 0 ? (unseen > 99 ? '99+' : unseen) : undefined,
        tabBarAccessibilityLabel: unseen > 0 ? `${t('nav.tabs.market')}، ${t('trader.market.newCountA11y', { count: unseen })}` : undefined,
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
      <SegmentedTabs<InboxTab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'new', label: t('trader.market.tabNew'), badge: unseen },
          { key: 'offered', label: t('trader.market.tabOffered') },
        ]}
      />
    </View>
  );

  let body;
  if (list.loading) body = <Loading />;
  else if (list.error) body = <ErrorState error={list.error} onRetry={() => void list.reload()} />;
  else
    body = (
      <FlatList
        data={list.items}
        keyExtractor={(i: InboxItem) => i.id}
        renderItem={({ item }: { item: InboxItem }) => <InboxRow item={item} onPress={openRequest} />}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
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
          ) : (
            <EmptyState icon="pricetags-outline" title={t('trader.market.emptyOffered')} message={t('trader.market.emptyOfferedHint')} />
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
