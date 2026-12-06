/**
 * Typed tool arguments without a new dependency: each tool declares its
 * arguments once, as the JSON-schema subset the model is shown (OpenAI
 * `tools` format), and `checkArgs` enforces that same schema on whatever the
 * model sends back — types, required keys, enums, string/array length and
 * number ranges. Unknown keys are dropped (never passed to a service), and
 * numbers sent as strings ("2") are coerced the way the REST pipes do.
 *
 * Validation here is the first gate only: the services still run their own
 * checks (ownership, state, caps) exactly as for the REST endpoints.
 */

export interface ArgSchema {
  type: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  description?: string;
  enum?: readonly (string | number)[];
  properties?: Record<string, ArgSchema>;
  required?: readonly string[];
  items?: ArgSchema;
  maxLength?: number;
  minLength?: number;
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  minItems?: number;
}

export type ArgCheck<T = Record<string, unknown>> = { ok: true; value: T } | { ok: false; errors: string[] };

/** Default caps so no declared string or list is unbounded. */
const DEFAULT_MAX_STRING = 2000;
const DEFAULT_MAX_ITEMS = 50;

function checkValue(schema: ArgSchema, value: unknown, path: string, errors: string[]): unknown {
  switch (schema.type) {
    case 'string': {
      if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
      if (typeof value !== 'string') {
        errors.push(`${path}: expected string`);
        return undefined;
      }
      const s = value.trim();
      if (s.length > (schema.maxLength ?? DEFAULT_MAX_STRING)) errors.push(`${path}: too long`);
      if (schema.minLength !== undefined && s.length < schema.minLength) errors.push(`${path}: too short`);
      if (schema.enum && !schema.enum.includes(s)) errors.push(`${path}: must be one of ${schema.enum.join(', ')}`);
      return s;
    }
    case 'number':
    case 'integer': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      if (typeof n !== 'number' || !Number.isFinite(n)) {
        errors.push(`${path}: expected number`);
        return undefined;
      }
      if (schema.type === 'integer' && !Number.isInteger(n)) errors.push(`${path}: expected integer`);
      if (schema.minimum !== undefined && n < schema.minimum) errors.push(`${path}: below ${schema.minimum}`);
      if (schema.maximum !== undefined && n > schema.maximum) errors.push(`${path}: above ${schema.maximum}`);
      if (schema.enum && !schema.enum.includes(n)) errors.push(`${path}: not allowed`);
      return n;
    }
    case 'boolean': {
      if (value === 'true') return true;
      if (value === 'false') return false;
      if (typeof value !== 'boolean') {
        errors.push(`${path}: expected boolean`);
        return undefined;
      }
      return value;
    }
    case 'array': {
      if (!Array.isArray(value)) {
        errors.push(`${path}: expected array`);
        return undefined;
      }
      if (value.length > (schema.maxItems ?? DEFAULT_MAX_ITEMS)) errors.push(`${path}: too many items`);
      if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: too few items`);
      return schema.items ? value.slice(0, schema.maxItems ?? DEFAULT_MAX_ITEMS).map((v, i) => checkValue(schema.items!, v, `${path}[${i}]`, errors)) : [];
    }
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${path || 'args'}: expected object`);
        return undefined;
      }
      const src = value as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const key of schema.required ?? []) {
        if (src[key] === undefined || src[key] === null || src[key] === '') errors.push(`${path ? `${path}.` : ''}${key}: required`);
      }
      for (const [key, sub] of Object.entries(schema.properties ?? {})) {
        const v = src[key];
        if (v === undefined || v === null || (v === '' && !(schema.required ?? []).includes(key))) continue;
        const checked = checkValue(sub, v, path ? `${path}.${key}` : key, errors);
        if (checked !== undefined) out[key] = checked;
      }
      return out;
    }
    default:
      errors.push(`${path}: unsupported type`);
      return undefined;
  }
}

/** Validates and cleans the model's arguments against a tool's declared schema. */
export function checkArgs<T = Record<string, unknown>>(schema: ArgSchema, raw: unknown): ArgCheck<T> {
  const errors: string[] = [];
  const value = checkValue(schema, raw ?? {}, '', errors);
  return errors.length ? { ok: false, errors: errors.slice(0, 5) } : { ok: true, value: value as T };
}
