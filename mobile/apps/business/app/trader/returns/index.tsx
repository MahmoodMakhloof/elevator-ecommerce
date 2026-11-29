/**
 * OWNER: agent "business-trader" — Returns on my orders.
 *
 * GET /returns/trader (page by page, whole list kept for the buckets; only my lines at my prices). Buckets match
 * the portal: needs my reply → awaiting my receipt → with the platform → closed.
 * Lands on "needs reply" when something is waiting.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { Badge, Chip, EmptyState, ErrorState, Loading, Screen, Text, formatDate, formatMoney, traderApi, useI18n, useProgressiveList, useTheme, listSeparator } from '@montra/core';
import { RETURN_BUCKETS, bucketOf, countBuckets, piecesCount, returnValue, type ReturnBucket } from '../../../src/features/trader/returns/returnLogic';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';
import { useErrorToast } from '../../../src/features/trader/shared/useErrorToast';

type Filter = ReturnBucket | 'all';

export default function TraderReturnsScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload } = useProgressiveList((q, signal) => traderApi.listReturnsPage(q, signal), []);
  const [filter, setFilter] = useState<Filter | null>(null);
  useErrorToast(error, !!data);

  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const all = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countBuckets(all), [all]);
  const active: Filter = filter ?? (counts.needsReply ? 'needsReply' : 'all');
  const shown = useMemo(() => (active === 'all' ? all : all.filter((r) => bucketOf(r.status) === active)), [all, active]);

  const title = <Stack.Screen options={{ title: t('trader.screens.returns') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!data) return <Screen padded={false}>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const renderItem = ({ item: r }: { item: traderApi.TraderReturn }) => {
    const value = returnValue(r);
    const needsMe = bucketOf(r.status) === 'needsReply' || bucketOf(r.status) === 'awaitingReceipt';
    return (
      <Pressable
        onPress={() => router.push({ pathname: '/trader/returns/[id]', params: { id: r.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${t('trader.returns.orderRef', { number: r.order?.orderNumber ?? '' })}${listSeparator()}${t(`trader.status.return.${r.status}`)}`}
        style={({ pressed }) => ({
          gap: 6,
          padding: theme.spacing.md,
          borderRadius: theme.radius.lg,
          borderWidth: needsMe ? 2 : 1,
          borderColor: needsMe ? theme.colors.electric : theme.colors.border,
          backgroundColor: pressed ? theme.colors.muted : theme.colors.card,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
            {t('trader.returns.orderRef', { number: r.order?.orderNumber ?? '—' })}
          </Text>
          <StatusBadge kind="return" status={r.status} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm }}>
          <Badge label={t(`trader.returns.type.${r.returnType}`)} tone={r.returnType === 'REFUND_ONLY' ? 'warning' : 'primary'} />
          <Text variant="small">{t('trader.common.pieces', { count: piecesCount(r) })}</Text>
          <Text variant="small">{formatDate(r.requestedAt, locale)}</Text>
        </View>
        {r.reason ? (
          <Text variant="caption" numberOfLines={2}>
            {r.reason}
          </Text>
        ) : null}
        {value !== null ? <Text variant="label">{t('trader.returns.valueAtYourPrices', { amount: formatMoney(value, traderApi.STORE_CURRENCY, null, locale) })}</Text> : null}
      </Pressable>
    );
  };

  return (
    <Screen padded={false}>
      {title}
      <FlatList
        data={shown}
        keyExtractor={(r: traderApi.TraderReturn) => r.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        ListHeaderComponent={
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm, paddingBottom: theme.spacing.sm }}>
            {(['all', ...RETURN_BUCKETS] as Filter[]).map((f) => (
              <Chip
                key={f}
                label={counts[f] ? `${t(`trader.returns.buckets.${f}`)} (${counts[f]})` : t(`trader.returns.buckets.${f}`)}
                selected={active === f}
                onPress={() => setFilter(f)}
              />
            ))}
          </ScrollView>
        }
        ListEmptyComponent={
          all.length ? (
            <EmptyState icon="file-tray-outline" title={t('trader.returns.emptyBucket')} />
          ) : (
            <EmptyState icon="return-down-back-outline" title={t('trader.returns.emptyTitle')} message={t('trader.returns.emptyHint')} />
          )
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
    </Screen>
  );
}
