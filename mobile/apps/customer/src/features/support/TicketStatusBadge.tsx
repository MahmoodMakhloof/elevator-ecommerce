/** Support ticket status chip (same tones as the business app). */

import { Badge, useI18n, type BadgeTone, type cabinApi } from '@montra/core';

const TONES: Record<cabinApi.SupportStatus, BadgeTone> = {
  OPEN: 'electric',
  PENDING: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
};

export function TicketStatusBadge({ status }: { status: cabinApi.SupportStatus }) {
  const { t } = useI18n();
  return <Badge label={t(`account.support.status.${status}`)} tone={TONES[status] ?? 'neutral'} />;
}
