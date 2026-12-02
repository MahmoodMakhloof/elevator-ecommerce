/**
 * OWNER: agent "business-factory-shared".
 * Accept / decline an offered cabin order. Accepting assigns it to me at the
 * cost frozen when the order was placed and reveals the customer; declining
 * moves it to the next factory (and costs reliability score), so both confirm.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, cabinApi, toast, useI18n } from '@montra/core';
import { confirmAction } from '../shared/confirm';
import { acceptErrorMessage } from './errors';
import { isOfferExpired, useNow } from './OfferCountdown';
import { ReasonSheet } from './ReasonSheet';

export interface OfferActionsProps {
  orderId: string;
  respondBy: string | null;
  onAccepted: (order: cabinApi.CabinOrderDetail) => void;
  onDeclined: () => void;
  /** Reload after a failure (the offer may have moved on). */
  onStale: () => void;
}

export function OfferActions({ orderId, respondBy, onAccepted, onDeclined, onStale }: OfferActionsProps) {
  const { t } = useI18n();
  const now = useNow();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const expired = isOfferExpired(respondBy, now);

  const accept = async () => {
    const ok = await confirmAction({
      title: t('factory.offers.acceptTitle'),
      message: t('factory.offers.acceptBody'),
      confirmLabel: t('factory.offers.acceptConfirm'),
    });
    if (!ok) return;
    setBusy('accept');
    try {
      const order = await cabinApi.acceptOffer(orderId);
      toast.success(t('factory.offers.accepted'));
      onAccepted(order);
    } catch (err) {
      toast.error(acceptErrorMessage(err, t));
      onStale();
    } finally {
      setBusy(null);
    }
  };

  const decline = async (reason: string) => {
    setBusy('decline');
    try {
      await cabinApi.rejectOffer(orderId, reason);
      setDeclineOpen(false);
      toast.success(t('factory.offers.declined'));
      onDeclined();
    } catch (err) {
      toast.error(acceptErrorMessage(err, t));
      setDeclineOpen(false);
      onStale();
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.row}>
      <Button
        label={t('factory.offers.decline')}
        variant="outline"
        disabled={busy !== null || expired}
        onPress={() => setDeclineOpen(true)}
        style={styles.flex}
      />
      <Button
        label={t('factory.offers.accept')}
        variant="electric"
        icon="checkmark"
        loading={busy === 'accept'}
        disabled={busy !== null || expired}
        onPress={accept}
        style={styles.flex}
      />
      <ReasonSheet
        visible={declineOpen}
        title={t('factory.offers.declineTitle')}
        message={t('factory.offers.declineBody')}
        label={t('factory.offers.declineReasonLabel')}
        placeholder={t('factory.offers.declineReasonPlaceholder')}
        requiredError={t('factory.offers.declineReasonRequired')}
        confirmLabel={t('factory.offers.declineConfirm')}
        busy={busy === 'decline'}
        onClose={() => setDeclineOpen(false)}
        onConfirm={(r) => void decline(r)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
