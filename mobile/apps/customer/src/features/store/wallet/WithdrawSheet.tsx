/**
 * «سحب الرصيد» (v10 buyer #7): method (bank transfer / InstaPay / mobile
 * wallet), the account to pay to, and the amount (default: the whole balance)
 * → POST /wallet/withdrawals. The amount is reserved at once; finance pays it
 * and records the transfer reference, or rejects it (the money returns). One
 * pending request at a time: the wallet screen hides the button while one is
 * pending, and the server's MSA message (409 WITHDRAWAL_PENDING…) is shown as is.
 */

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Input,
  Modal,
  Text,
  WITHDRAWAL_DETAILS_MAX,
  WITHDRAWAL_METHODS,
  apiErrorMessage,
  normalizeDigits,
  storeApi,
  toast,
  useI18n,
  type WithdrawalMethod,
  currencyLabel,
} from '@montra/core';
import { ChoiceRow } from '../../../components/ChoiceRow';
import { useMoney } from '../lib/format';

const DETAILS_MIN = 4;

export function WithdrawSheet({
  visible,
  onClose,
  balance,
  currency,
  onRequested,
}: {
  visible: boolean;
  onClose: () => void;
  balance: number;
  currency: string;
  onRequested: (w: storeApi.WalletWithdrawal) => void;
}) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const [method, setMethod] = useState<WithdrawalMethod>('BANK_TRANSFER');
  const [details, setDetails] = useState('');
  const [whole, setWhole] = useState(true);
  const [amount, setAmount] = useState('');
  const [errors, setErrors] = useState<{ details?: string; amount?: string }>({});
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setErrors({});
    setWhole(true);
    setAmount('');
  }, [visible]);

  const submit = async () => {
    if (sending.current) return;
    const n = Number(normalizeDigits(amount).replace(/[,\s]/g, ''));
    const next = {
      details: details.trim().length >= DETAILS_MIN ? undefined : t('buyer.withdraw.detailsRequired'),
      amount: whole ? undefined : !(n > 0) ? t('buyer.withdraw.amountInvalid') : n > balance ? t('buyer.withdraw.amountTooHigh', { balance: money(balance, currency) }) : undefined,
    };
    setErrors(next);
    if (next.details || next.amount) return;
    sending.current = true;
    setBusy(true);
    try {
      const w = await storeApi.requestWithdrawal({
        method,
        accountDetails: details.trim().slice(0, WITHDRAWAL_DETAILS_MAX),
        ...(whole ? {} : { amount: Math.round(n * 100) / 100 }),
      });
      toast.success(t('buyer.withdraw.requested'));
      onRequested(w);
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('buyer.withdraw.failed')));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('buyer.withdraw.title')}
      footer={
        <Button
          label={t('buyer.withdraw.submit', { amount: whole ? money(balance, currency) : amount ? money(Number(normalizeDigits(amount).replace(/[,\s]/g, '')) || 0, currency) : '' })}
          variant="electric"
          size="lg"
          fullWidth
          loading={busy}
          onPress={() => void submit()}
        />
      }
    >
      <Text variant="caption" tone="muted">
        {t('buyer.withdraw.hint')}
      </Text>
      <Text variant="label">{t('buyer.withdraw.method')}</Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {WITHDRAWAL_METHODS.map((m) => (
          <ChoiceRow key={m} label={t(`buyer.withdraw.methods.${m}`)} hint={t(`buyer.withdraw.methodHints.${m}`)} selected={method === m} onPress={() => setMethod(m)} />
        ))}
      </View>
      <Input
        label={t('buyer.withdraw.details')}
        placeholder={t(`buyer.withdraw.detailsPlaceholder.${method}`)}
        value={details}
        onChangeText={(v) => {
          setDetails(v);
          if (errors.details) setErrors((e) => ({ ...e, details: undefined }));
        }}
        maxLength={WITHDRAWAL_DETAILS_MAX}
        multiline
        error={errors.details}
      />
      <Text variant="label">{t('buyer.withdraw.amount')}</Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        <ChoiceRow label={t('buyer.withdraw.whole')} hint={money(balance, currency)} selected={whole} onPress={() => setWhole(true)} />
        <ChoiceRow label={t('buyer.withdraw.part')} selected={!whole} onPress={() => setWhole(false)} />
      </View>
      {!whole ? (
        <Input
          label={t('buyer.withdraw.amountLabel', { currency: currencyLabel(currency, locale) })}
          value={amount}
          onChangeText={(v) => {
            setAmount(normalizeDigits(v).replace(/[^\d.,]/g, ''));
            if (errors.amount) setErrors((e) => ({ ...e, amount: undefined }));
          }}
          keyboardType="decimal-pad"
          maxLength={12}
          ltr
          error={errors.amount}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  options: { gap: 8 },
});
