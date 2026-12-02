import { Badge, useI18n } from '@montra/core';
import { statusKey, statusTone, type StatusKind } from './labels';

/** Localized, colour-coded status pill used by every list card and detail header. */
export function StatusBadge({ kind, status }: { kind: StatusKind; status: string }) {
  const { t } = useI18n();
  return <Badge label={t(statusKey(kind, status))} tone={statusTone(status)} />;
}
