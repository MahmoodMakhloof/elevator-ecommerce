/** A small count pill for a row's trailing slot (99+ cap). */

import { Badge, useI18n } from '@montra/core';

export function CountBadge({ count }: { count: number }) {
  const { t } = useI18n();
  if (count <= 0) return null;
  return <Badge label={count > 99 ? '99+' : String(count)} tone="signal" accessibilityLabel={t('buyer.answers.countA11y', { count })} />;
}
