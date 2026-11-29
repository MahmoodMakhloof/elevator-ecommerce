/**
 * Rows of a cabin order's frozen configuration. Orders placed against the old
 * per-factory catalog carry four fixed `selections`; newer ones carry `lines`
 * covering whatever groups the standard catalog had (same rule as the web).
 */
import type { Locale, Money, projectsApi } from '@montra/core';

export interface SnapshotRow {
  group: string;
  option: string;
  amount: Money | null;
}

const LEGACY: Array<[key: string, en: string, ar: string]> = [
  ['wall', 'Wall material', 'خامة الجدران'],
  ['ceiling', 'Ceiling', 'السقف'],
  ['floor', 'Floor', 'الأرضية'],
  ['doorStyle', 'Door style', 'نمط الباب'],
];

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
  return LEGACY.filter(([k]) => !!sel[k]).map(([k, en, arLabel]) => {
    const s = sel[k]!;
    return { group: ar ? arLabel : en, option: (ar ? s.nameAr || s.name : s.name || s.nameAr) || '', amount: s.price ?? null };
  });
}
