/**
 * Preferred visit day as chips (the next 10 days, Fridays skipped) instead
 * of a date picker: no extra native module, two taps, and the backend only
 * needs a calendar date.
 */
import { type Locale } from '@montra/core';

export interface DayChoice {
  key: string; // YYYY-MM-DD
  label: string;
}

export function upcomingDays(locale: Locale, count = 10): DayChoice[] {
  const out: DayChoice[] = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (out.length < count) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 5) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let label = key;
    try {
      label = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    } catch {
      // Older engines without Intl: the ISO date still reads fine.
    }
    out.push({ key, label });
  }
  return out;
}
