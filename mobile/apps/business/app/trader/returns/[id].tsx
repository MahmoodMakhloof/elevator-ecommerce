/**
 * OWNER: agent "business-trader" — Return detail and decision.
 * Params: `id` return id
 *
 * GET /returns/:id (trader view), PATCH /returns/:id/status with the supplier
 * transitions only: REQUESTED → UNDER_REVIEW / APPROVED / REJECTED,
 * UNDER_REVIEW → APPROVED / REJECTED, APPROVED → PROCESSING (received).
 * Rejecting requires a reason (sent as notes); 403 = platform-only step, 409 = moved meanwhile.
 */

import { useState } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import {
  Badge,
  Button,
  Divider,
  ErrorState,
  Input,
  Loading,
  Price,
  Screen,
  Text,
  assetUrl,
  formatDate,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { hintKey, lineValue, returnActions, returnValue } from '../../../src/features/trader/returns/returnLogic';
import { ReasonSheet } from '../../../src/features/trader/shared/ReasonSheet';
import { InfoRow, Section } from '../../../src/features/trader/shared/Section';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';
import { confirmAction } from '../../../src/features/trader/shared/confirm';
import { actionErrorMessage, isConflict } from '../../../src/features/trader/shared/errors';
import { firstImage, itemName } from '../../../src/features/trader/shared/format';
import { useErrorToast } from '../../../src/features/trader/shared/useErrorToast';

const CUR = traderApi.STORE_CURRENCY;

export default function TraderReturnScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: ret, error, loading, refreshing, refresh, reload, setData } = useApi(() => traderApi.getReturn(String(id)), [id], { enabled: !!id });
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<traderApi.TraderReturnAction | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  useErrorToast(error, !!ret);

  const title = <Stack.Screen options={{ title: t('trader.screens.return') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!ret) return <Screen padded={false}>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const actions = returnActions(ret.status);
  const total = returnValue(ret);

  const apply = async (status: traderApi.TraderReturnAction, note?: string) => {
    setBusy(status);
    try {
      const updated = await traderApi.updateReturnStatus(ret.id, { status, notes: note || undefined });
      toast.success(t(`trader.returns.updated.${status}`));
      setData((prev) => (prev ? { ...prev, ...updated } : updated));
      setNotes('');
      setRejectOpen(false);
      void refresh();
    } catch (err) {
      toast.error(actionErrorMessage(err, t, 'trader.returns.forbidden'));
      if (isConflict(err)) void reload();
    } finally {
      setBusy(null);
    }
  };

  const onAction = async (status: traderApi.TraderReturnAction) => {
    if (status === 'REJECTED') {
      setRejectOpen(true);
      return;
    }
    const ok = await confirmAction({
      title: t(`trader.returns.confirmTitle.${status}`),
      message: t(`trader.returns.confirmBody.${status}`),
      confirmLabel: t(`trader.returns.actions.${status}`),
    });
    if (ok) await apply(status, notes.trim());
  };

  const timeline: Array<[string, string | null | undefined]> = [
    ['requested', ret.requestedAt],
    ['reviewed', ret.reviewedAt],
    ['approved', ret.approvedAt],
    ['completed', ret.completedAt],
    ['refunded', ret.refundedAt],
  ];

  // Primary first (approve / received), then review, reject last.
  const ordered = [...actions].sort((a, b) => ['APPROVED', 'PROCESSING', 'UNDER_REVIEW', 'REJECTED'].indexOf(a) - ['APPROVED', 'PROCESSING', 'UNDER_REVIEW', 'REJECTED'].indexOf(b));

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {title}
      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>{t('trader.returns.orderRef', { number: ret.order?.orderNumber ?? '—' })}</Text>
          <StatusBadge kind="return" status={ret.status} />
        </View>
        <Text variant="small" selectable>{t('trader.returns.returnNumber', { number: ret.returnNumber })}</Text>
        <Badge label={t(`trader.returns.type.${ret.returnType}`)} tone={ret.returnType === 'REFUND_ONLY' ? 'warning' : 'primary'} />
        <Text variant="body">{t(`trader.returns.hints.${hintKey(ret)}`)}</Text>
      </Section>

      {ordered.length ? (
        <Section title={t('trader.returns.nextStep')} icon="flag-outline">
          <Input label={t('trader.returns.notesLabel')} placeholder={t('trader.returns.notesPlaceholder')} value={notes} onChangeText={setNotes} multiline maxLength={1000} />
          {ordered.map((a, i) => (
            <Button
              key={a}
              label={t(`trader.returns.actions.${a}`)}
              variant={a === 'REJECTED' ? 'destructive' : i === 0 ? 'electric' : 'outline'}
              icon={a === 'REJECTED' ? 'close-circle-outline' : a === 'UNDER_REVIEW' ? 'eye-outline' : 'checkmark-circle-outline'}
              fullWidth
              loading={busy === a}
              disabled={busy !== null && busy !== a}
              onPress={() => void onAction(a)}
            />
          ))}
        </Section>
      ) : null}

      <Section title={t('trader.returns.customerReason')} icon="chatbubble-ellipses-outline">
        <Text variant="body" selectable>{ret.reason}</Text>
        {ret.isShippingError ? <Text variant="caption" tone="warning">{t('trader.returns.shippingError')}</Text> : null}
        {ret.notes ? <InfoRow label={t('trader.returns.yourNotes')} value={ret.notes} /> : null}
      </Section>

      <Section title={t('trader.returns.itemsSection')} icon="cube-outline">
        {(ret.returnItems ?? []).map((line) => {
          const item = line.orderItem?.item;
          const image = firstImage(item?.images);
          const value = lineValue(line);
          return (
            <View key={line.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
                {image ? <Image source={{ uri: assetUrl(image) ?? image }} style={{ width: 48, height: 48, borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }} contentFit="cover" /> : null}
                <View style={{ flex: 1 }}>
                  <Text variant="body" numberOfLines={2}>{itemName(item, locale) || t('trader.common.notAvailable')}</Text>
                  <Text variant="small">{t('trader.common.qtyTimes', { count: line.quantity })}</Text>
                </View>
                {value !== null ? <Price amount={value} currency={CUR} variant="label" /> : <Text variant="small">{t('trader.returns.priceUnknown')}</Text>}
              </View>
              {line.reason ? <Text variant="small">{t('trader.returns.itemNote', { note: line.reason })}</Text> : null}
              {line.exchangeItem ? (
                <Text variant="small" tone="primary">
                  {t('trader.returns.exchangeFor', { name: itemName(line.exchangeItem, locale), count: line.exchangeQuantity ?? line.quantity })}
                </Text>
              ) : null}
            </View>
          );
        })}
        {total !== null ? (
          <>
            <Divider />
            <InfoRow label={t('trader.returns.totalAtYourPrices')} value={<Price amount={total} currency={CUR} />} />
          </>
        ) : null}
      </Section>

      <Section title={t('trader.orders.timeline')} icon="time-outline">
        {timeline
          .filter(([, at]) => !!at)
          .map(([k, at]) => (
            <InfoRow key={k} label={t(`trader.returns.timeline.${k}`)} value={formatDate(at as string, locale, true)} />
          ))}
      </Section>

      <ReasonSheet
        visible={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={t('trader.returns.confirmTitle.REJECTED')}
        hint={t('trader.returns.confirmBody.REJECTED')}
        notesRequired
        notesRequiredMessage={t('trader.returns.rejectReasonRequired')}
        notesLabel={t('trader.common.reason')}
        submitLabel={t('trader.returns.actions.REJECTED')}
        destructive
        onSubmit={(_r, reason) => apply('REJECTED', reason)}
      />
    </Screen>
  );
}
