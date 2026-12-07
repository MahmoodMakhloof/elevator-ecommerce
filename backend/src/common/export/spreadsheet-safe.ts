/**
 * Spreadsheet formula-injection guard shared by every CSV/Excel export
 * (security audit 2026-12-07).
 *
 * Every STRING cell that starts with = + - @ (or a tab / CR, which Excel strips
 * before reading the rest) gets a leading apostrophe, whatever follows — the
 * old guard let "-1+cmd|..." and "+20 …" style strings through because they
 * began with a digit after the sign. Real numbers are passed as `number` and
 * formatted explicitly (finite only, no exponent), so a negative amount keeps
 * its sign and stays a number in the sheet.
 */

const FORMULA_START = /^[=+\-@\t\r]/;

/** The text a spreadsheet must never read as a formula. */
export function guardFormula(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return FORMULA_START.test(text) ? `'${text}` : text;
}

/** A number as plain decimal text ("" for NaN/Infinity); up to `maxDecimals` places, trailing zeros trimmed. */
export function formatNumberCell(n: number, maxDecimals = 6): string {
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n) >= 1e21) return BigInt(Math.round(n)).toString();
  const fixed = n.toFixed(maxDecimals);
  const trimmed = fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
  return trimmed === '-0' ? '0' : trimmed;
}

/** One RFC 4180 CSV cell: numbers formatted, Dates as ISO, every string guarded, then quoted when needed. */
export function csvCell(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'number') text = formatNumberCell(value);
  else if (typeof value === 'bigint') text = value.toString();
  else if (value instanceof Date) text = Number.isNaN(value.getTime()) ? '' : value.toISOString();
  else text = guardFormula(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV with a UTF-8 BOM (Excel opens Arabic correctly), CRLF line ends. */
export function toSafeCsv(header: string[], rows: Array<Array<unknown>>): string {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** A sheet cell value for xlsx writers: numbers stay numbers, everything else is guarded text. */
export function sheetCell(value: unknown): string | number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  return guardFormula(value);
}

/** Reverses guardFormula on import (a round-tripped sheet): "'=x" → "=x". */
export function unguardFormula(value: unknown): unknown {
  return typeof value === 'string' && /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value;
}
