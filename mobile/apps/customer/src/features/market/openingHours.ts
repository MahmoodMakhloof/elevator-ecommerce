/**
 * Trader opening hours copy (API v2 §4): «مفتوح حتى 9 م» / «يفتح السبت 9 ص».
 * Times arrive as «HH:MM» in the trader's time zone; shown 12-hour with
 * ص/م in Arabic (am/pm in English), Latin digits.
 */

import type { TFunction, TraderOpeningStatus } from '@montra/core';

export function clock(hhmm: string, t: TFunction): string {
  const [h, m] = hhmm.split(':').map((x) => Number(x));
  if (!Number.isFinite(h)) return hhmm;
  const hour = h % 24;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mins = Number.isFinite(m) && m > 0 ? `:${String(m).padStart(2, '0')}` : '';
  return t(hour < 12 ? 'journey.contact.am' : 'journey.contact.pm', { time: `${h12}${mins}` });
}

export function openingLine(s: TraderOpeningStatus | null | undefined, t: TFunction): string | null {
  if (!s) return null;
  if (s.openNow) return s.closesAt ? t('journey.contact.openUntil', { time: clock(s.closesAt, t) }) : t('journey.contact.openNow');
  if (s.opensAt) return t('journey.contact.opensAt', { day: t(`journey.contact.days.${s.opensAt.day}`), time: clock(s.opensAt.time, t) });
  return t('journey.contact.closed');
}
