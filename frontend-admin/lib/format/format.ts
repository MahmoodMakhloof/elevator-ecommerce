import { ADMIN_LOCALE } from "../i18n";

function toNumber(v: number | string | null | undefined): number {
  const n = typeof v === "string" ? Number(v) : v ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/**
 * Whole Egyptian pounds ("1,575 ج.م."), never decimals (owner rule).
 * `decimals` is an opt-in for reconciliation / exact-amount contexts only
 * (e.g. a ledger discrepancy of 0.37 must not read "0 ج.م.").
 */
export function formatMoney(
  v: number | string | null | undefined,
  { decimals = 0 }: { decimals?: number } = {},
): string {
  return new Intl.NumberFormat(ADMIN_LOCALE, {
    style: "currency", currency: "EGP", minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }).format(toNumber(v));
}

export function formatNumber(v: number | string | null | undefined): string {
  return new Intl.NumberFormat(ADMIN_LOCALE, { maximumFractionDigits: 0 }).format(toNumber(v));
}

function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "5 أكتوبر 2026" (+ time). "" for empty/invalid so tables never show "Invalid Date". */
export function formatDateText(
  v: string | number | Date | null | undefined,
  { withTime = false }: { withTime?: boolean } = {},
): string {
  const d = toDate(v);
  if (!d) return "";
  return new Intl.DateTimeFormat(ADMIN_LOCALE, {
    dateStyle: "medium", ...(withTime ? { timeStyle: "short" as const } : {}),
  }).format(d);
}

/** "منذ 5 دقائق" under a week, else formatDateText(). */
export function formatRelativeTime(v: string | number | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(v);
  if (!d) return "";
  const s = Math.round((d.getTime() - now.getTime()) / 1000);
  const a = Math.abs(s);
  const rtf = new Intl.RelativeTimeFormat(ADMIN_LOCALE, { numeric: "auto" });
  if (a < 60) return rtf.format(0, "second");
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (a < 7 * 86400) return rtf.format(Math.round(s / 86400), "day");
  return formatDateText(d);
}

/**
 * Whole-point change with an explicit sign ("+35٪", "-12٪", "0٪"); "—" when
 * unknown. Render inside <bdi dir="ltr"> so the sign stays in front.
 */
export function formatSignedPercent(points: number | null | undefined): string {
  if (points === null || points === undefined || !Number.isFinite(Number(points))) return "—";
  const n = Math.round(Number(points));
  return `${n > 0 ? "+" : n < 0 ? "-" : ""}${formatNumber(Math.abs(n))}٪`;
}

/** Percent points ("١٢٫٥٪"), up to `maxDecimals` decimals (default 2), Arabic digits. */
export function formatPercent(points: number | null | undefined, maxDecimals = 2): string {
  return `${new Intl.NumberFormat(ADMIN_LOCALE, { maximumFractionDigits: maxDecimals }).format(toNumber(points))}٪`;
}
