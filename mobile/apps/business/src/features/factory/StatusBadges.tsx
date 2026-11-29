/** OWNER: agent "business-factory-shared". Cabin order status and deposit chips. */

import { Badge, useI18n, type BadgeTone, type cabinApi } from '@montra/core';

const ORDER_TONES: Record<cabinApi.CabinOrderStatus, BadgeTone> = {
  PENDING: 'warning',
  CONFIRMED: 'electric',
  PROCESSING: 'primary',
  SHIPPED: 'primary',
  DELIVERED: 'success',
  CANCELLED: 'danger',
  DELIVERY_FAILED: 'danger',
};

const DEPOSIT_TONES: Record<cabinApi.CabinDepositStatus, BadgeTone> = {
  NOT_REQUIRED: 'neutral',
  PENDING: 'warning',
  RECEIPT_SUBMITTED: 'warning',
  CONFIRMED: 'success',
  SETTLED: 'success',
  REFUNDED: 'neutral',
  FORFEITED: 'success',
  WAIVED: 'neutral',
};

export function OrderStatusBadge({ status }: { status: cabinApi.CabinOrderStatus }) {
  const { t } = useI18n();
  return <Badge label={t(`factory.status.${status}`)} tone={ORDER_TONES[status] ?? 'neutral'} />;
}

export function DepositBadge({ status }: { status: cabinApi.CabinDepositStatus }) {
  const { t } = useI18n();
  return <Badge label={t(`factory.deposit.${status}`)} tone={DEPOSIT_TONES[status] ?? 'neutral'} icon="lock-closed-outline" />;
}
