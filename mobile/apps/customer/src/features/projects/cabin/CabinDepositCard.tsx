import { View } from 'react-native';
import { Card, Icon, Text, formatMoney, projectsApi, useI18n, useTheme } from '@montra/core';
import { BankDetailsCard } from '../shared/BankDetailsCard';
import { ReceiptForm } from '../shared/ReceiptForm';
import { StatusBadge } from '../shared/StatusBadge';

const TIMELINE: projectsApi.CabinDepositStatus[] = ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'SETTLED'];

/**
 * Deposit held in escrow by Montra (paid to the platform, released to the
 * factory after delivery). Pending → bank details + receipt upload; under
 * review → may re-upload; later states → timeline only (web CabinDepositCard).
 */
export function CabinDepositCard({ order, onUpdated }: { order: projectsApi.CabinOrder; onUpdated: (o: projectsApi.CabinOrder) => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  if (order.depositStatus === 'NOT_REQUIRED') return null;
  const actionable = order.depositStatus === 'PENDING' || order.depositStatus === 'RECEIPT_SUBMITTED';
  const idx = TIMELINE.indexOf(order.depositStatus);
  const amount = formatMoney(order.depositAmount, order.currency, null, locale);
  // The wallet may already have paid part of the deposit: the transfer is the rest.
  const transferDue = formatMoney(Math.max(0, Number(order.depositAmount) - Number(order.walletPaidAmount ?? 0)), order.currency, null, locale);
  const percent = Math.round(Number(order.depositPercent) * 100);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <Card>
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'flex-start' }}>
            <Icon name="shield-checkmark-outline" size={22} color={c.electric} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="subheading">{t('projects.cabin.depositTitle')}</Text>
              <Text variant="caption">{t('projects.cabin.depositEscrow')}</Text>
            </View>
            <StatusBadge kind="deposit" status={order.depositStatus} />
          </View>
          <View style={{ backgroundColor: c.accent, borderRadius: theme.radius.md, padding: theme.spacing.md, gap: 2 }}>
            <Text variant="caption">{t('projects.cabin.depositAmount')}</Text>
            <Text variant="title">{amount}</Text>
            {percent > 0 ? <Text variant="caption">{t('projects.cabin.depositPercent', { percent })}</Text> : null}
          </View>
          {idx >= 0 ? (
            <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel={t(`projects.status.deposit.${order.depositStatus}`)}>
              {TIMELINE.map((s, i) => (
                <View key={s} style={{ flex: 1, gap: 4 }}>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= idx ? c.primary : c.border }} />
                  <Text variant="small" tone={i <= idx ? 'default' : 'muted'} numberOfLines={2}>
                    {t(`projects.status.deposit.${s}`)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {order.depositStatus === 'RECEIPT_SUBMITTED' ? <Text variant="caption" tone="warning">{t('projects.cabin.depositReview')}</Text> : null}
        </View>
      </Card>
      {actionable ? (
        <>
          <BankDetailsCard load={(signal) => projectsApi.cabinPaymentDetails(signal)} amountLabel={t('projects.payment.amountToPay', { amount: transferDue })} />
          <Card>
            <ReceiptForm
              referenceRequired
              submitLabel={order.depositStatus === 'RECEIPT_SUBMITTED' ? t('projects.payment.replaceReceipt') : undefined}
              onSubmit={async (input) => onUpdated(await projectsApi.submitCabinDepositReceipt(order.id, input))}
            />
          </Card>
        </>
      ) : null}
    </View>
  );
}
