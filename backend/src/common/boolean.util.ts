/**
 * Parsing of boolean-ish input from query strings, form fields, and spreadsheet
 * cells.
 *
 * The app enables `transformOptions: { enableImplicitConversion: true }` on the
 * global ValidationPipe (see configure-app.ts). For a property declared
 * `boolean`, class-transformer's implicit conversion is a plain truthiness cast,
 * so EVERY non-empty value becomes `true` — including the strings `"false"` and
 * `"0"`. A client sending `isActive: "false"` would therefore *enable* the
 * record it meant to disable.
 *
 * Fixing that globally would change the contract of every DTO in the app, so
 * boolean fields that can arrive as text opt in to this parser instead. Values
 * it does not recognise are returned untouched, which leaves `@IsBoolean()` to
 * reject them with a 400 rather than silently guessing.
 */

const TRUE_TOKENS = new Set(['true', '1', 'yes', 'y', 'نعم']);
const FALSE_TOKENS = new Set(['false', '0', 'no', 'n', 'لا']);

/**
 * Normalises a boolean-ish value.
 *
 * - real booleans pass through
 * - `undefined`, `null`, and `''` become `undefined` (meaning "not supplied",
 *   so callers can distinguish "leave unchanged" from "set to false")
 * - recognised text/number tokens become the matching boolean
 * - anything else is returned as-is so validation can reject it
 */
export function parseBooleanish(value: unknown): unknown {
  if (typeof value === 'boolean') return value;
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
    return value;
  }
  if (typeof value === 'string') {
    const token = value.trim().toLowerCase();
    if (TRUE_TOKENS.has(token)) return true;
    if (FALSE_TOKENS.has(token)) return false;
  }
  return value;
}

/**
 * `@Transform(booleanish)` — the class-transformer adapter for parseBooleanish.
 *
 * Reads the RAW value out of the source object rather than using `value`. With
 * `enableImplicitConversion` on, class-transformer casts the incoming value to
 * the property's reflected type *before* custom transforms run, so `value` has
 * already collapsed to `true` by the time this is called and `"false"` is
 * indistinguishable from `"true"`. `obj[key]` is still the untouched input.
 */
export const booleanish = ({ value, obj, key }: {
  value: unknown;
  obj?: Record<string, unknown>;
  key?: string;
}): unknown => parseBooleanish(obj && key !== undefined ? obj[key] : value);
