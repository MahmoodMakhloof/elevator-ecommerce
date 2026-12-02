/**
 * OWNER: agent "business-factory-shared".
 * What the factory earns and how the money moves (cash on delivery model):
 * the customer pays the deposit to the platform (escrow) and the rest to the
 * factory at the door; the platform later transfers the deposit minus its dues.
 * Never shows the customer total or the platform margin.
 */

import { StyleSheet } from 'react-native';
import { Card, formatDate, formatMoney, SectionHeader, Text, useI18n, type cabinApi } from '@montra/core';
import { InfoRow } from '../shared/InfoRow';
import { DepositBadge } from './StatusBadges';

export function MoneyCard({ order }: { order: cabinApi.CabinOrder }) {
  const { t, locale } = useI18n();
  const money = (n: number) => formatMoney(n, order.currency, null, locale);
  const hasDeposit = order.depositStatus !== 'NOT_REQUIRED' && order.depositAmount > 0;

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.detail.money')} />
      <InfoRow label={t('factory.detail.yourPrice')} value={money(order.manufacturerPrice)} ltr />
      <Text variant="small">{t('factory.detail.yourPriceHint')}</Text>
      {hasDeposit ? (
        <InfoRow label={t('factory.detail.depositHeld')}>
          <Text variant="bodyStrong" style={styles.ltr}>
            {money(order.depositAmount)}
          </Text>
          <DepositBadge status={order.depositStatus} />
        </InfoRow>
      ) : (
        <InfoRow label={t('factory.detail.deposit')}>
          <DepositBadge status={order.depositStatus} />
        </InfoRow>
      )}
      {order.status !== 'CANCELLED' ? (
        <>
          <InfoRow label={t('factory.detail.collectOnDelivery')} value={money(order.amountToCollectFromCustomer)} ltr />
          {order.depositPayoutAmount > 0 ? <InfoRow label={t('factory.detail.payoutAfterSettlement')} value={money(order.depositPayoutAmount)} ltr /> : null}
          {order.manufacturerOwesPlatform > 0 ? <InfoRow label={t('factory.detail.owesPlatform')} value={money(order.manufacturerOwesPlatform)} ltr /> : null}
        </>
      ) : null}
      {order.depositSettledAt ? <Text variant="caption">{t('factory.detail.settledOn', { date: formatDate(order.depositSettledAt, locale) })}</Text> : null}
      <InfoRow label={t('factory.detail.paymentStatus')} value={t(`factory.detail.payment.${order.paymentStatus}`)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  ltr: { writingDirection: 'ltr' },
});
