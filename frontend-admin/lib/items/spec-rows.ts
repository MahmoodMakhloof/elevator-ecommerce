/**
 * Key/value rows for the item specifications editor.
 *
 * The admin edits specs as text rows, but stored specs are JSON and may hold
 * numbers or arrays (seed data: `speed: 2.5`, `features: [...]`). A row whose
 * text still matches how the original value was displayed keeps the original
 * value, so opening and saving an item never silently turns 2.5 into "2.5" or
 * an array into a string.
 */

export interface SpecRowValue {
  key: string;
  value: string;
}

export function displaySpecValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

export function specsToRows(specs: unknown): SpecRowValue[] {
  if (!specs || typeof specs !== "object" || Array.isArray(specs)) return [];
  return Object.entries(specs as Record<string, unknown>).map(([key, value]) => ({
    key,
    value: displaySpecValue(value),
  }));
}

/**
 * Rows → specifications object. Blank keys or values are dropped; a later
 * duplicate key wins. Returns `{}` when every row is removed, so an edit that
 * clears the specs actually reaches the server (undefined would be a no-op).
 */
export function rowsToSpecs(
  rows: SpecRowValue[],
  original?: Record<string, unknown> | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const row of rows) {
    const key = row.key.trim();
    const value = row.value.trim();
    if (!key || !value) continue;
    const prev = original && Object.prototype.hasOwnProperty.call(original, key) ? original[key] : undefined;
    out[key] = prev !== undefined && displaySpecValue(prev) === row.value ? prev : value;
  }
  return out;
}
