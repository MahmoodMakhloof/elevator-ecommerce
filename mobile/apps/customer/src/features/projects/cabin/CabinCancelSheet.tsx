/**
 * «إلغاء الطلب» for a cabin order (v10 buyer #2): allowed until a factory
 * accepts it (`canCancel`). Confirm sheet with an optional reason →
 * POST /cabin/orders/:id/cancel. The wallet part of the deposit returns at once;
 * a bank deposit is refunded by finance. The server's MSA message is shown on
 * 409 (accepted meanwhile / receipt under review).
 */

import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Input, Modal, Text, apiErrorMessage, projectsApi, toast, useI18n, useTheme } from '@montra/core';

const REASON_MAX = 500;

export function CabinCancelSheet({
  visible,
  onClose,
  order,
  onCancelled,
}: {
  visible: boolean;
  onClose: () => void;
  order: projectsApi.CabinOrder;
  onCancelled: (o: projectsApi.CabinOrder) => void;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const paidFromWallet = Number(order.walletPaidAmount ?? 0) > 0;
  const transferConfirmed = order.depositStatus === 'CONFIRMED';

  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const next = await projectsApi.cancelCabinOrder(order.id, reason.trim().slice(0, REASON_MAX) || undefined);
      toast.success(t('buyer.cabin.cancelled'));
      onCancelled(next);
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('buyer.cabin.cancelFailed')));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('buyer.cabin.cancelTitle')}
      footer={
        <View style={styles.footer}>
          <Button label={t('buyer.cabin.cancelConfirm')} variant="destructive" size="lg" fullWidth loading={busy} onPress={() => void submit()} />
          <Button label={t('buyer.cabin.keep')} variant="ghost" fullWidth disabled={busy} onPress={onClose} />
        </View>
      }
    >
      <Text variant="body">{t('buyer.cabin.cancelBody', { number: order.orderNumber })}</Text>
      {paidFromWallet || transferConfirmed ? (
        <View style={[styles.note, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
          <Icon name="information-circle-outline" size={20} color={c.actionText} />
          <Text variant="caption" style={styles.flex}>
            {[paidFromWallet ? t('buyer.cabin.refundWallet') : null, transferConfirmed ? t('buyer.cabin.refundBank') : null].filter(Boolean).join(' ')}
          </Text>
        </View>
      ) : null}
      <Input
        label={t('buyer.cabin.reasonLabel')}
        placeholder={t('buyer.cabin.reasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
        maxLength={REASON_MAX}
        multiline
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 4 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12 },
  flex: { flex: 1 },
});
