/**
 * OWNER: agent "customer-store".
 * Turns an item's raw `specifications` JSON into rows worth showing — a port
 * of the web's lib/catalog/specs.ts rules:
 *  - parser noise is dropped (`variant`, and `model` / `brand`, which repeat
 *    the name and the brand line);
 *  - unit-keyed measurements (`mm`, `kg`, `hp`…) are kept only when the
 *    product's own name states that number, because the import parser
 *    sometimes guessed the unit wrong ("7.5 كيلو وات" stored as kg);
 *  - descriptive keys pass through, labelled when known (store.specs.*).
 */

import type { TFunction } from '@montra/core';
import { listSeparator } from '@montra/core';

export interface SpecRow {
  key: string;
  label: string;
  value: string;
}

const UNIT_KEYS: Record<string, string> = { mm: 'mm', cm: 'cm', kg: 'kg', hp: 'hp', amp: 'amp', volt: 'volt', meter: 'meter' };
const SKIP = new Set(['variant', 'model', 'brand']);
const KNOWN = new Set([
  'capacity', 'load', 'power', 'voltage', 'current', 'origin', 'country', 'speed', 'maxspeed', 'dimensions', 'size',
  'width', 'height', 'length', 'depth', 'weight', 'diameter', 'material', 'color', 'finish', 'type', 'warranty',
]);

function valueText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(valueText).filter(Boolean).join(listSeparator());
  if (typeof v === 'object') return '';
  return String(v).trim();
}

export function specRows(
  specs: Record<string, unknown> | null | undefined,
  names: { name: string; nameAr?: string | null },
  t: TFunction,
): SpecRow[] {
  if (!specs || typeof specs !== 'object') return [];
  const haystack = `${names.nameAr ?? ''} ${names.name}`;
  const rows: SpecRow[] = [];
  for (const [rawKey, raw] of Object.entries(specs)) {
    const key = rawKey.toLowerCase().replace(/[\s_-]/g, '');
    if (SKIP.has(key)) continue;
    const value = valueText(raw);
    if (!value) continue;
    if (UNIT_KEYS[key]) {
      // Keep a measurement only when the name itself backs the number up.
      if (!haystack.includes(value)) continue;
      rows.push({ key: rawKey, label: t(`store.specs.unit.${key}`), value: `${value} ${t(`store.specs.unitSuffix.${key}`)}` });
      continue;
    }
    rows.push({ key: rawKey, label: KNOWN.has(key) ? t(`store.specs.${key}`) : rawKey, value });
  }
  return rows;
}
