/**
 * Cabin delivery confirmation (docs/STORE.md "Cabin"): once the cabin is
 * shipped the customer presses «استلمت الكابينة»; the escrowed deposit is
 * released to the factory automatically after the dispute window unless the
 * customer reports a problem here first (then Montra reviews it).
 */

import { useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage, Button, Card, Input, Text, formatDate, projectsApi, toast, useApi, useI18n, useTheme } from '@montra/core';

export function CabinDeliveryCard({ order, onChanged }: { order: projectsApi.CabinOrder; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const shown = order.status === 'SHIPPED' || order.status === 'DELIVERED';
  const state = useApi((signal) => projectsApi.cabinDelivery(order.id, signal), [order.id, order.status], { enabled: shown });
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  if (!shown) return null;
  const d = state.data;
  const settled = d?.depositStatus === 'SETTLED';

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      setReporting(false);
      await state.refresh();
      onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.cabin.delivery.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subheading">{t('projects.cabin.delivery.title')}</Text>
        {d?.disputeOpenedAt ? (
          <Text variant="body" tone="warning">{t('projects.cabin.delivery.disputed')}</Text>
        ) : d?.customerConfirmedAt ? (
          <Text variant="body">
            {settled
              ? t('projects.cabin.delivery.released')
              : t('projects.cabin.delivery.confirmed', { date: d.releaseAt ? formatDate(d.releaseAt, locale) : '' })}
          </Text>
        ) : (
          <>
            <Text variant="caption">{t('projects.cabin.delivery.hint', { days: d?.disputeWindowDays ?? 3 })}</Text>
            <Button
              label={t('projects.cabin.delivery.confirm')}
              variant="electric"
              icon="checkmark-done-outline"
              loading={busy}
              onPress={() => void run(() => projectsApi.confirmCabinReceived(order.id), t('projects.cabin.delivery.thanks'))}
              fullWidth
            />
          </>
        )}
        {!settled && !d?.disputeOpenedAt ? (
          reporting ? (
            <>
              <Input label={t('projects.cabin.delivery.reason')} value={reason} onChangeText={setReason} multiline maxLength={2000} />
              <Button
                label={t('projects.cabin.delivery.sendReport')}
                variant="outline"
                loading={busy}
                disabled={reason.trim().length < 5}
                onPress={() => void run(() => projectsApi.disputeCabinOrder(order.id, reason.trim()), t('projects.cabin.delivery.reported'))}
                fullWidth
              />
            </>
          ) : (
            <Button label={t('projects.cabin.delivery.report')} variant="ghost" icon="alert-circle-outline" onPress={() => setReporting(true)} fullWidth />
          )
        ) : null}
      </View>
    </Card>
  );
}
