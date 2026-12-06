/**
 * «سدّد المستحقات» on one dues invoice (docs/STORE.md "Trader dues").
 * Two ways: upload a bank-transfer receipt (one receipt = one payment; finance
 * confirms it in admin and the invoice turns PAID), or — when the platform
 * holds at least the invoice amount for this account — settle it from that
 * money at once. GET /trader/commissions/invoices/:id/pay-options drives it.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  cabinApi,
  compressImage,
  Input,
  isApiError,
  SectionHeader,
  storeApi,
  Text,
  toast,
  useApi,
  useI18n,
} from '@montra/core';
import { pickPhoto } from './pickPhoto';
import { usePlatformMoney } from './money';
import { confirmAction } from './confirm';
import { useTeamRole } from '../../lib/teamRole';

export function PayDuesCard({ invoiceId, onPaid }: { invoiceId: string; onPaid?: () => void }) {
  const { t } = useI18n();
  const money = usePlatformMoney();
  // Paying dues is owner-only on the API (money.write): team members see a note.
  const isOwner = useTeamRole().role === 'OWNER';
  const opts = useApi((signal) => cabinApi.duesPayOptions(invoiceId, signal), [invoiceId]);
  const [receipt, setReceipt] = useState<{ url: string; uri: string } | null>(null);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState<'upload' | 'send' | 'held' | null>(null);

  const data = opts.data;
  if (!data || !data.payable) return null;
  if (!isOwner) {
    return (
      <Card>
        <Text variant="caption">{t('shared.dues.ownerOnly')}</Text>
      </Card>
    );
  }

  const pick = async () => {
    const photo = await pickPhoto(t('shared.dues.receiptTitle'));
    if (!photo) return;
    setBusy('upload');
    try {
      const file = await compressImage(photo, 'document');
      const { url } = await storeApi.uploadReceipt(file);
      setReceipt({ url, uri: file.uri });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.dues.uploadFailed')));
    } finally {
      setBusy(null);
    }
  };

  /** 409 PAYMENT_PENDING (a transfer is under review) / INVOICE_NOT_PAYABLE get their own text. */
  const payError = (err: unknown) => {
    const code = isApiError(err) ? (err.body as { code?: unknown } | null | undefined)?.code : undefined;
    if (code === 'PAYMENT_PENDING') return t('shared.dues.pendingConflict');
    if (code === 'INVOICE_NOT_PAYABLE') return t('shared.dues.notPayable');
    return apiErrorMessage(err, t('shared.dues.failed'));
  };

  const send = async () => {
    if (!receipt) return;
    setBusy('send');
    try {
      await cabinApi.payDuesByTransfer(invoiceId, { receiptUrl: receipt.url, reference: reference.trim() || undefined });
      toast.success(t('shared.dues.sent'));
      setReceipt(null);
      setReference('');
      await opts.refresh();
      onPaid?.();
    } catch (err) {
      toast.error(payError(err));
      void opts.refresh();
    } finally {
      setBusy(null);
    }
  };

  const fromHeld = async () => {
    const ok = await confirmAction({
      title: t('shared.dues.heldConfirmTitle'),
      message: t('shared.dues.heldConfirmBody', { amount: money(data.amount) }),
      confirmLabel: t('shared.dues.heldConfirmOk'),
    });
    if (!ok) return;
    setBusy('held');
    try {
      await cabinApi.payDuesFromHeld(invoiceId);
      toast.success(t('shared.dues.paidFromHeld'));
      await opts.refresh();
      onPaid?.();
    } catch (err) {
      toast.error(payError(err));
      void opts.refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('shared.dues.title')} />
      <Text variant="body">{t('shared.dues.amount', { amount: money(data.amount) })}</Text>
      {data.pendingPayment ? (
        <View style={styles.row}>
          <Badge label={t('shared.dues.pending')} tone="warning" />
          <Text variant="caption" style={styles.flex}>
            {t('shared.dues.pendingHint')}
          </Text>
        </View>
      ) : (
        <>
          {data.lastRejection ? (
            <Text variant="caption" tone="danger">
              {t('shared.dues.rejected', { reason: data.lastRejection.reason ?? '' })}
            </Text>
          ) : null}
          {data.canPayFromHeld ? (
            <Button
              label={t('shared.dues.payFromHeld', { amount: money(data.heldForYou) })}
              variant="electric"
              icon="swap-horizontal-outline"
              loading={busy === 'held'}
              disabled={!!busy}
              onPress={fromHeld}
              fullWidth
            />
          ) : null}
          <Text variant="caption">{t('shared.dues.transferHint')}</Text>
          {receipt ? <Image source={{ uri: receipt.uri }} style={styles.preview} contentFit="cover" /> : null}
          <Button
            label={receipt ? t('shared.dues.changeReceipt') : t('shared.dues.attachReceipt')}
            variant="outline"
            icon="camera-outline"
            loading={busy === 'upload'}
            disabled={!!busy}
            onPress={pick}
            fullWidth
          />
          {receipt ? (
            <>
              <Input label={t('shared.dues.reference')} value={reference} onChangeText={setReference} maxLength={120} ltr />
              <Button label={t('shared.dues.send')} variant="electric" icon="checkmark-circle-outline" loading={busy === 'send'} disabled={!!busy} onPress={send} fullWidth />
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  preview: { width: '100%', height: 180, borderRadius: 12 },
});
