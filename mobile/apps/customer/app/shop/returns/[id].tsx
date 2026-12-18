/**
 * OWNER: agent "customer-store" — Return detail (status, lines, replacement,
 * refund) with "withdraw request" while it is REQUESTED / UNDER_REVIEW.
 * Params: `id` return id
 */

import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  ErrorState,
  formatDate,
  Loading,
  Screen,
  SectionHeader,
  storeApi,
  Text,
  toast,
  useApi,
  useI18n,
  useSession,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { OrderItemRow } from '../../../src/features/store/components/OrderItemRow';
import { productName, toNumber, useMoney } from '../../../src/features/store/lib/format';
import { canCancelReturn, returnTone } from '../../../src/features/store/lib/status';

export default function ShopReturnIdScreen() {
  const { t, locale } = useI18n();
  const money = useMoney();
  const { id } = useLocalSearchParams<{ id: string }>();
  const returnId = String(id ?? '');
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: r, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.getReturn(returnId, signal), [returnId, signedIn], {
    enabled: signedIn && !!returnId,
  });
  const [busy, setBusy] = useState(false);

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.return') }} />
        <SignInPrompt context="returns" />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.return') }} />
        <Loading />
      </Screen>
    );
  }
  if (error || !r) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.return') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const status = r.aggregateStatus ?? r.status;
  const withdraw = () =>
    Alert.alert(t('store.returns.withdrawTitle'), t('store.returns.withdrawMessage'), [
      { text: t('common.no'), style: 'cancel' },
      {
        text: t('store.returns.withdraw'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await storeApi.cancelReturn(r.id);
            toast.success(t('store.returns.withdrawn'));
            await refresh();
          } catch (err) {
            toast.error(apiErrorMessage(err, t('store.returns.withdrawFailed')));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  const dates: Array<[string, string | null | undefined]> = [
    ['store.returns.requestedAt', r.requestedAt],
    ['store.returns.reviewedAt', r.reviewedAt],
    ['store.returns.approvedAt', r.approvedAt],
    ['store.returns.completedAt', r.completedAt],
  ];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('store.returns.number', { ref: r.returnNumber }) }} />
      <Card style={styles.card}>
        <View style={styles.row}>
          <Text variant="heading" style={styles.flex}>
            {r.returnType === 'REFUND_ONLY' ? t('store.returns.kindRefund') : t('store.returns.kindExchange')}
          </Text>
          <Badge label={t(`store.returnStatus.${status}`)} tone={returnTone(status)} />
        </View>
        {dates
          .filter(([, d]) => !!d)
          .map(([key, d]) => (
            <Text key={key} variant="caption">
              {t(key, { date: formatDate(d ?? '', locale) })}
            </Text>
          ))}
        {r.order ? (
          <Button
            label={t('store.orders.number', { ref: r.order.orderNumber })}
            variant="ghost"
            size="sm"
            icon="receipt-outline"
            onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: r.orderId } })}
          />
        ) : null}
      </Card>

      <Card style={styles.card}>
        <Text variant="label">{t('store.returns.reason')}</Text>
        <Text variant="body">{r.reason}</Text>
        {r.notes ? (
          <>
            <Text variant="label">{t('store.returns.teamNotes')}</Text>
            <Text variant="body">{r.notes}</Text>
          </>
        ) : null}
      </Card>

      <SectionHeader title={t('store.returns.lines')} />
      <Card padded={false}>
        {(r.returnItems ?? []).map((line) =>
          line.orderItem ? (
            <OrderItemRow key={line.id} line={line.orderItem} quantity={line.quantity} currency={r.order?.currency}>
              {line.exchangeItem ? (
                <Text variant="small" tone="primary">
                  {t('store.returns.replacementLine', { name: productName(line.exchangeItem, locale), count: line.exchangeQuantity ?? line.quantity })}
                </Text>
              ) : null}
              {line.reason ? <Text variant="small">{line.reason}</Text> : null}
            </OrderItemRow>
          ) : null,
        )}
      </Card>

      {r.refundAmount != null && toNumber(r.refundAmount) > 0 ? (
        <Card style={styles.card}>
          <Text variant="label">{t('store.returns.refund')}</Text>
          <Text variant="bodyStrong">{money(r.refundAmount, r.order?.currency)}</Text>
          {r.refundMethod ? <Text variant="caption">{t(`store.refundMethod.${r.refundMethod}`)}</Text> : null}
        </Card>
      ) : null}

      {r.splitReturns && r.splitReturns.length > 1 ? (
        <Card style={styles.card}>
          <Text variant="label">{t('store.returns.split', { count: r.splitReturns.length })}</Text>
          {r.splitReturns.map((s) => (
            <View key={s.id} style={styles.row}>
              <Text variant="caption" style={styles.flex}>
                {s.returnNumber}
              </Text>
              <Badge label={t(`store.returnStatus.${s.status}`)} tone={returnTone(s.status)} />
            </View>
          ))}
        </Card>
      ) : null}

      {r.exchangeOrder ? (
        <Button
          label={t('store.returns.exchangeOrder', { ref: r.exchangeOrder.orderNumber })}
          variant="outline"
          icon="swap-horizontal-outline"
          onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: r.exchangeOrder?.id ?? '' } })}
          fullWidth
        />
      ) : null}

      {canCancelReturn(r.status) ? (
        <Button label={t('store.returns.withdraw')} variant="destructive" icon="close-circle-outline" loading={busy} onPress={withdraw} fullWidth />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
});
