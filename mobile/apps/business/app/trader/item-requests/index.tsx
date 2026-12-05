/**
 * OWNER: agent "business-trader" — My requests to add catalog items.
 *
 * GET /item-requests/mine (whole list), PATCH /item-requests/:id/cancel for PENDING ones.
 * Approved / merged requests link to "add your price" on the resulting catalog item.
 */

import { useCallback, useRef } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Text,
  assetUrl,
  formatDate,
  localizedName,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';
import { confirmAction } from '../../../src/features/trader/shared/confirm';
import { actionErrorMessage } from '../../../src/features/trader/shared/errors';
import { firstImage, itemName } from '../../../src/features/trader/shared/format';
import { useErrorToast } from '../../../src/features/trader/shared/useErrorToast';

export default function ItemRequestsScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(() => traderApi.myItemRequests(), []);
  useErrorToast(error, !!data);

  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const cancel = async (req: traderApi.ItemRequest) => {
    const ok = await confirmAction({ title: t('trader.itemRequests.cancelConfirm'), message: t('trader.itemRequests.cancelBody'), confirmLabel: t('trader.itemRequests.cancel'), destructive: true });
    if (!ok) return;
    try {
      await traderApi.cancelItemRequest(req.id);
      toast.success(t('trader.itemRequests.cancelled'));
      setData((prev) => prev?.map((r) => (r.id === req.id ? { ...r, status: 'CANCELLED' } : r)));
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    }
  };

  const title = <Stack.Screen options={{ title: t('trader.screens.itemRequests') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!data) return <Screen padded={false}>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const renderItem = ({ item: r }: { item: traderApi.ItemRequest }) => {
    const image = firstImage(r.images);
    const listable = (r.status === 'APPROVED' || r.status === 'MERGED') && r.resultingItemId;
    return (
      <Card>
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            {image ? <Image source={{ uri: assetUrl(image) ?? image }} style={{ width: 56, height: 56, borderRadius: theme.radius.sm, backgroundColor: theme.colors.muted }} contentFit="cover" /> : null}
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="bodyStrong">{itemName(r, locale)}</Text>
              <Text variant="small">{[localizedName(r.category, locale), r.brand, formatDate(r.createdAt, locale)].filter(Boolean).join(' · ')}</Text>
              <StatusBadge kind="itemRequest" status={r.status} />
            </View>
          </View>
          {r.status === 'REJECTED' && r.rejectionReason ? <Text variant="caption" tone="danger">{t('trader.itemRequests.rejectionReason', { reason: r.rejectionReason })}</Text> : null}
          {r.status === 'MERGED' ? <Text variant="caption">{t('trader.itemRequests.mergedNote')}</Text> : null}
          {r.status === 'APPROVED' ? <Text variant="caption" tone="success">{t('trader.itemRequests.approvedNote')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
            {listable ? (
              <Button
                label={t('trader.itemRequests.listIt')}
                icon="pricetag-outline"
                size="sm"
                onPress={() => router.push({ pathname: '/trader/products/new', params: { itemId: r.resultingItemId as string } })}
              />
            ) : null}
            {r.status === 'PENDING' ? <Button label={t('trader.itemRequests.cancel')} icon="close" variant="ghost" size="sm" onPress={() => void cancel(r)} /> : null}
          </View>
        </View>
      </Card>
    );
  };

  return (
    <Screen padded={false}>
      {title}
      <FlatList
        data={data}
        keyExtractor={(r: traderApi.ItemRequest) => r.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.md }}>
            <Text variant="caption">{t('trader.itemRequests.subtitle')}</Text>
            <Button label={t('trader.itemRequests.new')} icon="add" variant="electric" onPress={() => router.push('/trader/item-requests/new')} />
          </View>
        }
        ListEmptyComponent={<EmptyState icon="document-text-outline" title={t('trader.itemRequests.empty')} message={t('trader.itemRequests.emptyHint')} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      />
    </Screen>
  );
}
