/**
 * OWNER: agent "business-factory-shared".
 * Production status updates a factory may make (backend VALID_STATUS_TRANSITIONS):
 * PENDING→CONFIRMED (needs a confirmed deposit), CONFIRMED→PROCESSING ("start
 * production") or straight to SHIPPED, PROCESSING→SHIPPED, SHIPPED→DELIVERED,
 * and cancel from any open state. Delivery reminds the amount to collect, since
 * the cash collected at the door is never seen by the platform.
 * v10: «تم الشحن» opens ShipSheet (optional note + expected arrival for the customer).
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, cabinApi, formatMoney, SectionHeader, Text, toast, useI18n, type IconName } from '@montra/core';
import { confirmAction } from '../shared/confirm';
import { statusErrorMessage } from './errors';
import { ReasonSheet } from './ReasonSheet';
import { ShipSheet } from './ShipSheet';

const DEPOSIT_UNCONFIRMED: cabinApi.CabinDepositStatus[] = ['PENDING', 'RECEIPT_SUBMITTED'];

interface Step {
  status: cabinApi.CabinOrderStatus;
  label: string;
  body: string;
  icon: IconName;
}

export function OrderActions({ order, onUpdated, onStale }: { order: cabinApi.CabinOrder; onUpdated: (o: cabinApi.CabinOrder) => void; onStale: () => void }) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState<cabinApi.CabinOrderStatus | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [shipOpen, setShipOpen] = useState(false);

  const allowed = cabinApi.CABIN_STATUS_TRANSITIONS[order.status] ?? [];
  const collect = order.amountToCollectFromCustomer;
  const steps: Step[] = [];
  if (allowed.includes('CONFIRMED')) steps.push({ status: 'CONFIRMED', label: t('factory.detail.confirmOrder'), body: t('factory.detail.confirmOrderBody'), icon: 'checkmark-circle-outline' });
  if (allowed.includes('PROCESSING')) steps.push({ status: 'PROCESSING', label: t('factory.detail.startProduction'), body: t('factory.detail.startProductionBody'), icon: 'construct-outline' });
  if (allowed.includes('SHIPPED')) steps.push({ status: 'SHIPPED', label: t('factory.detail.markShipped'), body: t('factory.detail.markShippedBody'), icon: 'car-outline' });
  if (allowed.includes('DELIVERED')) {
    steps.push({
      status: 'DELIVERED',
      label: t('factory.detail.markDelivered'),
      body: collect > 0 ? t('factory.detail.markDeliveredBody', { amount: formatMoney(collect, order.currency, null, locale) }) : t('factory.detail.markDeliveredNoCollect'),
      icon: 'checkmark-done-outline',
    });
  }
  const canCancel = allowed.includes('CANCELLED');
  if (!steps.length && !canCancel) return null;

  const depositGated = DEPOSIT_UNCONFIRMED.includes(order.depositStatus);

  const ship = async (shipping: { shippingNote?: string; shippingEta?: string }) => {
    setBusy('SHIPPED');
    try {
      onUpdated(await cabinApi.updateOrderStatus(order.id, 'SHIPPED', undefined, shipping));
      setShipOpen(false);
      toast.success(t('factory.detail.statusUpdated'));
    } catch (err) {
      toast.error(statusErrorMessage(err, t));
      setShipOpen(false);
      onStale();
    } finally {
      setBusy(null);
    }
  };

  const advance = async (step: Step) => {
    if (step.status === 'SHIPPED') {
      setShipOpen(true);
      return;
    }
    const ok = await confirmAction({ title: step.label, message: step.body, confirmLabel: step.label });
    if (!ok) return;
    setBusy(step.status);
    try {
      onUpdated(await cabinApi.updateOrderStatus(order.id, step.status));
      toast.success(t('factory.detail.statusUpdated'));
    } catch (err) {
      toast.error(statusErrorMessage(err, t));
      onStale();
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (reason: string) => {
    setBusy('CANCELLED');
    try {
      onUpdated(await cabinApi.updateOrderStatus(order.id, 'CANCELLED', reason));
      setCancelOpen(false);
      toast.success(t('factory.detail.cancelled'));
    } catch (err) {
      toast.error(statusErrorMessage(err, t));
      setCancelOpen(false);
      onStale();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.detail.actions')} />
      {steps.map((step, i) => {
        const gated = step.status === 'CONFIRMED' && depositGated;
        return (
          <Button
            key={step.status}
            label={step.label}
            icon={gated ? 'lock-closed-outline' : step.icon}
            // The first allowed step is the natural next one; others (e.g. skip to shipped) are secondary.
            variant={i === 0 ? 'electric' : 'outline'}
            loading={busy === step.status}
            disabled={busy !== null || gated}
            onPress={() => void advance(step)}
            fullWidth
          />
        );
      })}
      {steps.some((s) => s.status === 'CONFIRMED') && depositGated ? (
        <Text variant="caption" tone="warning">
          {t('factory.detail.depositGate')}
        </Text>
      ) : null}
      {canCancel ? (
        <View>
          <Button label={t('factory.detail.cancel')} variant="ghost" disabled={busy !== null} onPress={() => setCancelOpen(true)} />
        </View>
      ) : null}
      <ShipSheet visible={shipOpen} busy={busy === 'SHIPPED'} onClose={() => setShipOpen(false)} onConfirm={(s) => void ship(s)} />
      <ReasonSheet
        visible={cancelOpen}
        title={t('factory.detail.cancelTitle')}
        message={t('factory.detail.cancelWarning')}
        label={t('factory.detail.cancelReasonLabel')}
        placeholder={t('factory.detail.cancelReasonPlaceholder')}
        requiredError={t('factory.detail.cancelReasonRequired')}
        confirmLabel={t('factory.detail.cancelConfirm')}
        busy={busy === 'CANCELLED'}
        onClose={() => setCancelOpen(false)}
        onConfirm={(r) => void cancel(r)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
});
