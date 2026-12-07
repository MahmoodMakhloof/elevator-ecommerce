/**
 * One CSV cell, safe to open in a spreadsheet. A cell a spreadsheet would read
 * as a formula (leading = + - @ tab or CR) is prefixed with a single quote so
 * opening the export never runs it — item names come from suppliers, via
 * approved item requests — then RFC 4180 quoting applies. Same rule as the
 * backend's ledger export (escapeCsvCell in trader-ledger.service.ts).
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  // Real numbers are formatted explicitly and keep their sign (security audit
  // 2026-12-07); every string is guarded whatever follows its first character.
  if (typeof value === "number") return Number.isFinite(value) ? `"${String(value)}"` : "";
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}
