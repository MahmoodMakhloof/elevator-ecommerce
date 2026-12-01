/**
 * «ادفع من المحفظة» for a held order or a cabin deposit (docs/STORE.md "Wallet"):
 * shows the balance and pays as much of the amount still due as it covers;
 * the rest stays a bank transfer. Hidden when the admin switched it off or
 * the balance is empty.
 */

import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { apiErrorMessage, Button, Card, storeApi, Text, toast, useApi, useI18n } from '@montra/core';
import { useMoney } from '../lib/format';

export function WalletPayButton({ due, currency, pay, onPaid }: { due: number; currency?: string; pay: () => Promise<{ walletDebited: number; transferDue: number }>; onPaid: () => void }) {
  const { t } = useI18n();
  const money = useMoney();
  const options = useApi((signal) => storeApi.paymentOptions(signal), []);
  const wallet = useApi((signal) => storeApi.wallet(signal), []);
  const [busy, setBusy] = useState(false);
  const balance = wallet.data?.balance ?? 0;
  if (!(due > 0) || options.data?.walletEnabled === false || !(balance > 0)) return null;
  const covers = balance >= due;

  const onPress = async () => {
    setBusy(true);
    try {
      const r = await pay();
      toast.success(r.transferDue > 0 ? t('store.walletPay.partial', { amount: money(r.walletDebited, currency), rest: money(r.transferDue, currency) }) : t('store.walletPay.full'));
      void wallet.refresh();
      onPaid();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.walletPay.failed')));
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
