/**
 * Rows of a cabin order's frozen configuration. Orders placed against the old
 * per-factory catalog carry four fixed `selections`; newer ones carry `lines`
 * covering whatever groups the standard catalog had (same rule as the web).
 */
import { getT, type Locale, type Money, type projectsApi } from '@montra/core';

export interface SnapshotRow {
  group: string;
  option: string;
  amount: Money | null;
}

/** Fixed groups of legacy orders; labels in projects.cabin.legacyGroups. */
const LEGACY = ['wall', 'ceiling', 'floor', 'doorStyle'] as const;

export function snapshotRows(snap: projectsApi.CabinOrderSnapshot, locale: Locale): SnapshotRow[] {
  const ar = locale === 'ar';
  if (Array.isArray(snap.lines)) {
    return snap.lines.map((l) => ({
      group: (ar ? l.groupNameAr || l.groupName : l.groupName || l.groupNameAr) || l.groupCode || '',
      option: (ar ? l.optionNameAr || l.optionName : l.optionName || l.optionNameAr) || '',
      amount: l.amount ?? null,
    }));
  }
  const sel = snap.selections ?? {};
  const t = getT();
  return LEGACY.filter((k) => !!sel[k]).map((k) => {
    const s = sel[k]!;
    return { group: t(`projects.cabin.legacyGroups.${k}`), option: (ar ? s.nameAr || s.name : s.name || s.nameAr) || '', amount: s.price ?? null };
  });
}
