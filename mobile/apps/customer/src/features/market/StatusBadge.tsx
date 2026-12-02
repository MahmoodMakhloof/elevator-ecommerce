/** Request status pill, same wording and tones as the web (MyRequestsClient StatusBadge). */

import { Badge, useI18n, type BadgeTone, type PartRequestStatus } from '@montra/core';

const TONES: Record<PartRequestStatus, BadgeTone> = {
  OPEN: 'success',
  CLOSED: 'neutral',
  EXPIRED: 'warning',
  CANCELLED: 'neutral',
};

export function StatusBadge({ status }: { status: PartRequestStatus }) {
  const { t } = useI18n();
  return <Badge label={t(`market.status.${status}`)} tone={TONES[status] ?? 'neutral'} />;
}
