/**
 * OWNER: agent "customer-store" — New return request for lines of an order.
 * Params: `orderId`
 *
 * Same choices as the web (app/returns/new/[orderId]):
 *  - kind: money back (lines sent without an exchange item → REFUND_ONLY) or
 *    exchange (each line needs a replacement: the same product or another one
 *    picked from the catalogue; exchange quantity = returned quantity);
 *  - which lines and how many, and a reason (required).
 * The server enforces delivery, payment and the return window; its message
 * is shown as-is when it refuses.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Input,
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
import { OptionCard } from '../../../src/features/store/components/OptionCard';
import { OrderItemRow } from '../../../src/features/store/components/OrderItemRow';
import { QuantityStepper } from '../../../src/features/store/components/QuantityStepper';
import { ReplacementPicker } from '../../../src/features/store/components/ReplacementPicker';
import { orderRef, productName } from '../../../src/features/store/lib/format';
import { canRequestReturn } from '../../../src/features/store/lib/status';

type Kind = 'REFUND_ONLY' | 'EXCHANGE';

interface LineState {
  quantity: number;
  mode: 'same' | 'other';
  other?: { id: string; name: string };
}

export default function ShopReturnsNewScreen() {
  const { t, locale } = useI18n();
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const id = String(orderId ?? '');
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: order, error, loading, reload } = useApi((signal) => storeApi.getOrder(id, signal), [id, signedIn], { enabled: signedIn && !!id });
  const [kind, setKind] = useState<Kind | null>(null);
  const [selected, setSelected] = useState<Record<string, LineState>>({});
  const [reason, setReason] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const items = useMemo(() => (order?.orderItems ?? []).filter((i) => !!i.itemId), [order]);

  const title = t('store.screens.newReturn');
  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title }} />
        <SignInPrompt context="returns" />
      </Screen>
    );
  }
  if (!id) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title }} />
        <EmptyState
          icon="receipt-outline"
          title={t('store.returns.pickOrder')}
          action={{ label: t('store.links.orders'), onPress: () => router.replace('/shop/orders') }}
        />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title }} />
        <Loading />
      </Screen>
    );
  }
  if (error || !order) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  if (!canRequestReturn(order.status)) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title }} />
        <EmptyState icon="time-outline" title={t('store.returns.notDelivered')} message={t('store.returns.notDeliveredHint', { status: t(`store.orderStatus.${order.status}`) })} />
      </Screen>
    );
  }

  const toggle = (line: storeApi.StoreOrderItem) =>
    setSelected((s) => {
      const next = { ...s };
      if (next[line.id]) delete next[line.id];
      else next[line.id] = { quantity: line.quantity, mode: 'same' };
      return next;
    });
  const patch = (lineId: string, p: Partial<LineState>) => setSelected((s) => ({ ...s, [lineId]: { ...s[lineId], ...p } }));

  const entries = Object.entries(selected);
  const replacementFor = (lineId: string, st: LineState): string | undefined =>
    st.mode === 'other' ? st.other?.id : items.find((i) => i.id === lineId)?.itemId ?? undefined;
  const missingReplacement = kind === 'EXCHANGE' && entries.some(([lineId, st]) => !replacementFor(lineId, st));

  const submit = async () => {
    if (!kind) return toast.error(t('store.returns.errors.kind'));
    if (entries.length === 0) return toast.error(t('store.returns.errors.lines'));
    if (missingReplacement) return toast.error(t('store.returns.errors.replacement'));
    if (!reason.trim()) return toast.error(t('store.returns.errors.reason'));
    setSubmitting(true);
    try {
      await storeApi.createReturn({
        orderId: order.id,
        reason: reason.trim(),
        isShippingError: false,
        items: entries.map(([orderItemId, st]) =>
          kind === 'REFUND_ONLY'
            ? { orderItemId, quantity: st.quantity }
            : { orderItemId, quantity: st.quantity, exchangeItemId: replacementFor(orderItemId, st), exchangeQuantity: st.quantity },
        ),
      });
      toast.success(kind === 'REFUND_ONLY' ? t('store.returns.sentRefund') : t('store.returns.sentExchange'));
      router.replace('/shop/returns');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.returns.errors.failed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen
      scroll
      footer={<Button label={t('store.returns.submit')} variant="electric" size="lg" loading={submitting} disabled={!kind || entries.length === 0} onPress={submit} fullWidth />}
    >
      <Stack.Screen options={{ title }} />
      <Text variant="caption">{t('store.orders.number', { ref: orderRef(order) })}</Text>

      <SectionHeader title={t('store.returns.kindTitle')} />
      <OptionCard title={t('store.returns.kindRefund')} subtitle={t('store.returns.kindRefundHint')} selected={kind === 'REFUND_ONLY'} onPress={() => setKind('REFUND_ONLY')} />
      <OptionCard title={t('store.returns.kindExchange')} subtitle={t('store.returns.kindExchangeHint')} selected={kind === 'EXCHANGE'} onPress={() => setKind('EXCHANGE')} />

      <SectionHeader title={t('store.returns.linesTitle')} />
      {items.map((line) => {
        const st = selected[line.id];
        return (
          <View key={line.id} style={styles.line}>
            <Chip label={st ? t('store.returns.selected') : t('store.returns.select')} selected={!!st} onPress={() => toggle(line)} />
            <OrderItemRow line={line} currency={order.currency}>
              {st ? (
                <View style={styles.lineControls}>
                  <Text variant="small">{t('store.returns.qty')}</Text>
                  <QuantityStepper value={st.quantity} onChange={(q) => patch(line.id, { quantity: q })} max={line.quantity} compact />
                  {kind === 'EXCHANGE' ? (
                    <View style={styles.chips}>
                      <Chip label={t('store.returns.sameItem')} selected={st.mode === 'same'} onPress={() => patch(line.id, { mode: 'same' })} />
                      <Chip
                        label={st.other ? st.other.name : t('store.returns.otherItem')}
                        selected={st.mode === 'other'}
                        onPress={() => {
                          patch(line.id, { mode: 'other' });
                          setPicking(line.id);
                        }}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </OrderItemRow>
          </View>
        );
      })}

      <Input
        label={kind === 'EXCHANGE' ? t('store.returns.reasonExchange') : t('store.returns.reasonRefund')}
        value={reason}
        onChangeText={setReason}
        placeholder={t('store.returns.reasonPlaceholder')}
        multiline
        maxLength={2000}
      />
      <Text variant="small">{t('store.returns.policy')}</Text>

      <ReplacementPicker
        visible={picking !== null}
        onClose={() => setPicking(null)}
        onPick={(item: storeApi.StoreItem) => {
          if (picking) patch(picking, { mode: 'other', other: { id: item.id, name: productName(item, locale) } });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { gap: 4 },
  lineControls: { gap: 6, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
