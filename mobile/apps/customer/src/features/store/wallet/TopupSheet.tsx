/**
 * OWNER: agent "customer-store".
 * Wallet top-up, the same three steps as the web (WalletTopUpCard):
 * 1) amount + method (bank transfer / InstaPay) → POST /wallet/topups,
 * 2) transfer to the platform account quoting the reference code,
 * 3) upload the receipt → finance confirms and credits the wallet.
 * Opened with an existing pending top-up it starts at step 2.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { apiErrorMessage, Button, Chip, Input, Modal, normalizeDigits, storeApi, Text, toast, useI18n, currencyLabel } from '@montra/core';
import { BankDetailsCard } from '../components/BankDetailsCard';
import { ReceiptUpload } from '../components/ReceiptUpload';
import { useMoney } from '../lib/format';

const QUICK = [500, 1000, 2500, 5000];

export interface TopupSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Resume a pending top-up instead of creating one. */
  resume?: storeApi.WalletTopup | null;
  currency: string;
  onChanged: () => void;
}

export function TopupSheet({ visible, onClose, resume, currency, onChanged }: TopupSheetProps) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<storeApi.WalletTopupMethod>('BANK_TRANSFER');
  const [topup, setTopup] = useState<storeApi.WalletTopup | null>(null);
  const [account, setAccount] = useState<storeApi.CompanyAccount | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTopup(resume ?? null);
    setAmount('');
    // A resumed top-up needs the account again; payment options carry it.
    if (resume) storeApi.paymentOptions().then((o) => setAccount(o.bank)).catch(() => setAccount(null));
  }, [visible, resume]);

  const value = Number(normalizeDigits(amount).replace(/[^\d.]/g, ''));
  const valid = Number.isFinite(value) && value > 0 && value <= storeApi.MAX_TOPUP_AMOUNT;

  const create = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const res = await storeApi.createTopup(Math.round(value * 100) / 100, method);
      setTopup(res.topup);
      setAccount(res.companyAccount);
      onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.wallet.topupFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} onClose={onClose} title={t('store.wallet.topupTitle')}>
      {!topup ? (
        <View style={styles.step}>
          <Input
            label={t('store.wallet.amount', { currency: currencyLabel(currency, locale) })}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            ltr
            maxLength={10}
            error={amount && !valid ? t('store.wallet.amountInvalid') : null}
          />
          <View style={styles.chips}>
            {QUICK.map((q) => (
              <Chip key={q} label={money(q, currency)} selected={value === q} onPress={() => setAmount(String(q))} />
            ))}
          </View>
          <Text variant="label">{t('store.wallet.method')}</Text>
          <View style={styles.chips}>
            <Chip label={t('store.wallet.methods.BANK_TRANSFER')} selected={method === 'BANK_TRANSFER'} onPress={() => setMethod('BANK_TRANSFER')} icon="business-outline" />
            <Chip label={t('store.wallet.methods.INSTAPAY')} selected={method === 'INSTAPAY'} onPress={() => setMethod('INSTAPAY')} icon="flash-outline" />
          </View>
          <Button label={t('store.wallet.continue')} variant="electric" disabled={!valid} loading={busy} onPress={create} fullWidth />
        </View>
      ) : (
        <View style={styles.step}>
          <Text variant="body">{t('store.wallet.transferHint', { ref: topup.referenceCode })}</Text>
          {account ? <BankDetailsCard account={account} amountLabel={money(topup.amount, currency)} reference={topup.referenceCode} /> : <Text variant="caption">{t('store.bank.missing')}</Text>}
          <ReceiptUpload
            onSubmit={async (url) => {
              await storeApi.submitTopupReceipt(topup.id, url);
              onChanged();
              onClose();
            }}
          />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  step: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
