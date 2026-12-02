/**
 * «ادفع من المحفظة» for a held order or a cabin deposit (docs/STORE.md "Wallet"):
 * shows the balance and pays as much of the amount still due as it covers;
 * the rest stays a bank transfer. Hidden when the admin switched it off or
 * the balance is empty; disabled (with a note) while a transfer receipt is
 * under review — paying again would collect twice. Every pay intent carries an
 * idempotency key, kept across a network retry, so a retried tap never debits twice.
 */

import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { apiErrorMessage, Button, Card, isApiError, storeApi, Text, toast, useApi, useI18n } from '@montra/core';
import { useMoney } from '../lib/format';

const newPayKey = () => `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** The backend refusal code of a wallet pay call, if any. */
function errorCode(err: unknown): string | undefined {
  if (!isApiError(err)) return undefined;
  const body = err.body as { code?: unknown } | null | undefined;
  return typeof body?.code === 'string' ? body.code : undefined;
}

export function WalletPayButton({
  due,
  currency,
  underReview = false,
  pay,
  onPaid,
}: {
  due: number;
  currency?: string;
  /** A transfer receipt is waiting for finance. */
  underReview?: boolean;
  pay: (idempotencyKey: string) => Promise<{ walletDebited: number; transferDue: number }>;
  onPaid: () => void;
}) {
  const { t } = useI18n();
  const money = useMoney();
  const options = useApi((signal) => storeApi.paymentOptions(signal), []);
  const wallet = useApi((signal) => storeApi.wallet(signal), []);
  const [busy, setBusy] = useState(false);
  const payKey = useRef<string | null>(null);
  const balance = wallet.data?.balance ?? 0;
  if (!(due > 0) || options.data?.walletEnabled === false || !(balance > 0)) return null;
  if (underReview) {
    return (
      <Card style={styles.card}>
        <Text variant="caption">{t('store.walletPay.underReview')}</Text>
      </Card>
    );
  }
  const covers = balance >= due;

  const onPress = async () => {
    setBusy(true);
    payKey.current = payKey.current ?? newPayKey();
    try {
      const r = await pay(payKey.current);
      payKey.current = null;
      toast.success(r.transferDue > 0 ? t('store.walletPay.partial', { amount: money(r.walletDebited, currency), rest: money(r.transferDue, currency) }) : t('store.walletPay.full'));
      void wallet.refresh();
      onPaid();
    } catch (err) {
      // A refusal ends this intent (next tap = new key); a network failure keeps
      // the key so the retry replays instead of paying twice.
      if (isApiError(err) && !err.isNetworkError && !err.isTimeout && err.status > 0) payKey.current = null;
      const code = errorCode(err);
      if (code === 'RECEIPT_PENDING_REVIEW') toast.error(t('store.walletPay.receiptPending'));
      else if (code === 'NOTHING_TO_PAY') toast.error(t('store.walletPay.nothingToPay'));
      else if (code === 'INSUFFICIENT_BALANCE') toast.error(t('store.walletPay.insufficient'));
      else toast.error(apiErrorMessage(err, t('store.walletPay.failed')));
      if (code === 'RECEIPT_PENDING_REVIEW' || code === 'NOTHING_TO_PAY') onPaid();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="body">{t('store.walletPay.balance', { amount: money(balance, currency) })}</Text>
      <Button
        label={covers ? t('store.walletPay.payAll', { amount: money(due, currency) }) : t('store.walletPay.payPart', { amount: money(balance, currency) })}
        variant="electric"
        icon="wallet-outline"
        loading={busy}
        onPress={onPress}
        fullWidth
      />
      {!covers ? <Text variant="caption">{t('store.walletPay.restByTransfer', { amount: money(due - balance, currency) })}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: 8 } });
