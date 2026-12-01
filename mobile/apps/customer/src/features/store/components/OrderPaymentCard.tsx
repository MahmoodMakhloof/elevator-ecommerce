/**
 * OWNER: agent "customer-store".
 * The payment step of an order. Every new order waits for a bank/InstaPay
 * transfer that an admin verifies: while the money is owed this shows the
 * amount, the platform account and the receipt upload; afterwards, the state.
 * Labels follow the web's orderPaymentLabel (a waived FULL transfer is
 * collected in cash on delivery, so it must not read "paid in full").
 */

import { StyleSheet, View } from 'react-native';
import { Badge, Card, storeApi, Text, useI18n, type TFunction } from '@montra/core';
import { toNumber, useMoney } from '../lib/format';
import { canSubmitReceipt, depositTone } from '../lib/status';
import { BankDetailsCard } from './BankDetailsCard';
import { ReceiptUpload } from './ReceiptUpload';
import { WalletPayButton } from './WalletPayButton';

function methodLabel(o: storeApi.StoreOrder, t: TFunction): string {
  if (o.paymentMethod !== 'BANK_TRANSFER') return t(`store.paymentMethod.${o.paymentMethod ?? 'MANUAL'}`);
  const percent = toNumber(o.depositPercent);
  if (percent >= 1) return o.depositStatus === 'WAIVED' ? t('store.payment.waivedCod') : t('store.payment.fullTransfer');
  if (percent > 0) return t('store.payment.depositTransfer', { percent: Math.round(percent * 100) });
  return t('store.paymentMethod.BANK_TRANSFER');
}

export function OrderPaymentCard({ order, onChanged }: { order: storeApi.StoreOrder; onChanged: () => void }) {
  const { t } = useI18n();
  const money = useMoney();
  const owed = canSubmitReceipt(order);
  // The wallet may already have paid part of the hold; the transfer is the rest.
  const walletPaid = toNumber(order.walletPaidAmount);
  const due = Math.max(0, toNumber(order.depositAmount) - walletPaid);
  const amount = money(due, order.currency);
  const percent = toNumber(order.depositPercent);
  const balance = percent > 0 && percent < 1 ? Math.max(0, toNumber(order.total) - toNumber(order.depositAmount)) : 0;

  return (
    <View style={styles.wrap}>
      <Card style={styles.card}>
        <Text variant="subheading">{t('store.payment.title')}</Text>
        <Text variant="body">{methodLabel(order, t)}</Text>
        <View style={styles.row}>
          {order.depositStatus && order.depositStatus !== 'NOT_REQUIRED' ? (
            <Badge label={t(`store.depositStatus.${order.depositStatus}`)} tone={depositTone(order.depositStatus)} />
          ) : null}
          <Badge label={t(`store.paymentStatus.${order.paymentStatus}`)} tone={order.paymentStatus === 'PAID' ? 'success' : 'neutral'} />
        </View>
        {walletPaid > 0 ? <Text variant="caption">{t('store.walletPay.paidLine', { amount: money(walletPaid, order.currency) })}</Text> : null}
        {owed ? <Text variant="bodyStrong">{t('store.payment.transferAmount', { amount })}</Text> : null}
        {balance > 0 ? <Text variant="caption">{t('store.payment.balanceOnDelivery', { amount: money(balance, order.currency) })}</Text> : null}
        {order.paymentReceiptRejectedReason && order.depositStatus === 'PENDING' ? (
          <Text variant="caption" tone="danger">
            {t('store.payment.rejected', { reason: order.paymentReceiptRejectedReason })}
          </Text>
        ) : null}
        {order.depositStatus === 'RECEIPT_SUBMITTED' ? <Text variant="caption">{t('store.payment.underReview')}</Text> : null}
      </Card>

      {owed ? (
        <WalletPayButton
          due={due}
          currency={order.currency}
          underReview={order.depositStatus === 'RECEIPT_SUBMITTED'}
          pay={(key) => storeApi.payOrderFromWallet(order.id, undefined, key)}
          onPaid={onChanged}
        />
      ) : null}
      {owed && order.companyAccount ? (
        <BankDetailsCard account={order.companyAccount} amountLabel={amount} reference={order.orderNumber} />
      ) : null}
      {owed ? (
        <ReceiptUpload
          title={order.depositStatus === 'RECEIPT_SUBMITTED' ? t('store.receipt.replace') : undefined}
          withReference
          onSubmit={async (url, reference) => {
            await storeApi.submitOrderReceipt(order.id, url, reference);
            onChanged();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
