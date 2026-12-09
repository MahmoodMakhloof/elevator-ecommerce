/**
 * Pure rules of the fault-code library (growth item 3, docs/FAULT_CODES.md).
 * No Prisma here, so the validation the admin form, the Excel import and the
 * public pages rely on is unit-tested on its own.
 */

export const FAULT_CODE_SOURCES = ['MANUFACTURER_MANUAL', 'VERIFIED_TECHNICIAN'] as const;
export type FaultCodeSourceType = (typeof FAULT_CODE_SOURCES)[number];
export const FAULT_BRAND_KINDS = ['CONTROL', 'INVERTER'] as const;
export type FaultBrandKind = (typeof FAULT_BRAND_KINDS)[number];

export const LIMITS = {
  code: 40,
  codeSlug: 60,
  slug: 80,
  name: 120,
  version: 60,
  meaning: 4000,
  listItems: 12,
  listItem: 400,
  related: 12,
  sourceNote: 500,
  sourceUrl: 500,
  importRows: 2000,
} as const;

/** URL slug for a brand/model: ASCII lower-case, digits and "-" (Arabic letters kept). */
export function toSlug(raw: unknown, max: number = LIMITS.slug): string {
  return String(raw ?? '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

/** Brand slugs the public API routes use for itself (public/fault-codes/search, /paths). */
export const RESERVED_BRAND_SLUGS = new Set(['search', 'paths']);

/** A code as typed on a display: trimmed, inner spaces collapsed, upper-case ("e 35" → "E 35"). */
export function normalizeCode(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFKC')
    .replace(/[‎‏؜]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .slice(0, LIMITS.code);
}

/** URL segment of a code: "Er-35" → "er-35", "E.35" → "e-35", "#21" → "21". */
export function codeToSlug(code: string): string {
  return toSlug(code, LIMITS.codeSlug);
}

/**
 * A list cell or form field as clean lines: arrays are taken as-is; text splits
 * on new lines or ";" and drops numbering ("1- ", "١. ", "•"). Blank lines go,
 * each line is capped, and at most LIMITS.listItems are kept.
 */
export function toLines(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw.map((x) => String(x ?? '')) : String(raw ?? '').split(/\r?\n|;|؛/);
  return parts
    .map((s) =>
      s
        .trim()
        .replace(/^([0-9٠-٩]+\s*[-.)]|[•\-*])\s*/u, '')
        .trim()
        .slice(0, LIMITS.listItem),
    )
    .filter(Boolean)
    .slice(0, LIMITS.listItems);
}

export function isHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface FaultCodeInput {
  code: string;
  meaningAr: string;
  meaningEn?: string | null;
  causesAr?: string[];
  causesEn?: string[];
  checkStepsAr?: string[];
  checkStepsEn?: string[];
  sourceType: string;
  sourceNote: string;
  sourceUrl?: string | null;
}

export type FaultCodeProblem =
  | 'CODE_REQUIRED'
  | 'CODE_TOO_LONG'
  | 'CODE_NO_SLUG'
  | 'MEANING_REQUIRED'
  | 'MEANING_TOO_LONG'
  | 'SOURCE_TYPE_INVALID'
  | 'SOURCE_NOTE_REQUIRED'
  | 'SOURCE_NOTE_TOO_LONG'
  | 'SOURCE_URL_INVALID';

/** Everything wrong with a code's content; empty = valid. Same rules for the form and the import. */
export function validateFaultCode(input: FaultCodeInput): FaultCodeProblem[] {
  const out: FaultCodeProblem[] = [];
  const rawCode = String(input.code ?? '').trim();
  const code = normalizeCode(rawCode);
  if (!code) out.push('CODE_REQUIRED');
  else if (rawCode.length > LIMITS.code) out.push('CODE_TOO_LONG');
  else if (!codeToSlug(code)) out.push('CODE_NO_SLUG');
  const meaning = String(input.meaningAr ?? '').trim();
  if (!meaning) out.push('MEANING_REQUIRED');
  else if (meaning.length > LIMITS.meaning || String(input.meaningEn ?? '').length > LIMITS.meaning) out.push('MEANING_TOO_LONG');
  if (!(FAULT_CODE_SOURCES as readonly string[]).includes(String(input.sourceType ?? ''))) out.push('SOURCE_TYPE_INVALID');
  const note = String(input.sourceNote ?? '').trim();
  if (!note) out.push('SOURCE_NOTE_REQUIRED');
  else if (note.length > LIMITS.sourceNote) out.push('SOURCE_NOTE_TOO_LONG');
  const url = String(input.sourceUrl ?? '').trim();
  if (url && (url.length > LIMITS.sourceUrl || !isHttpUrl(url))) out.push('SOURCE_URL_INVALID');
  return out;
}

/** Fields whose change after review sends a code back to DRAFT (it must be checked again). */
export const CONTENT_FIELDS = [
  'code',
  'meaningAr',
  'meaningEn',
  'causesAr',
  'causesEn',
  'checkStepsAr',
  'checkStepsEn',
  'relatedItemIds',
  'relatedCategoryIds',
  'sourceType',
  'sourceNote',
  'sourceUrl',
  'modelId',
] as const;

/** True when the patch changes anything a reviewer vouched for. */
export function touchesReviewedContent(before: Record<string, unknown>, patch: Record<string, unknown>): boolean {
  return CONTENT_FIELDS.some((k) => k in patch && patch[k] !== undefined && JSON.stringify(patch[k] ?? null) !== JSON.stringify(before[k] ?? null));
}

/** A JSON column read back as string[] (anything else → []). */
export function jsonLines(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];
}

/** A JSON column of ids read back as a de-duplicated string[] capped at LIMITS.related. */
export function jsonIds(v: unknown): string[] {
  return [...new Set(jsonLines(v).map((s) => s.trim()))].slice(0, LIMITS.related);
}

/** Search text: trimmed, collapsed, Arabic-Indic digits to Latin, max 60 chars. */
export function normalizeQuery(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 60);
}

// ── Excel import ──────────────────────────────────────────────────────────

/** Column order of the import sheet (and the template). */
export const IMPORT_COLUMNS = [
  'brand',
  'brand_kind',
  'model',
  'version',
  'code',
  'meaning_ar',
  'meaning_en',
  'causes_ar',
  'causes_en',
  'check_steps_ar',
  'check_steps_en',
  'related_item_slugs',
  'related_category_slugs',
  'source_type',
  'source_note',
  'source_url',
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
export type ImportRaw = Partial<Record<ImportColumn, unknown>>;

export interface ImportRowParsed {
  brandName: string;
  brandSlug: string;
  brandKind: FaultBrandKind;
  modelName: string;
  modelSlug: string;
  version: string | null;
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  causesAr: string[];
  causesEn: string[];
  checkStepsAr: string[];
  checkStepsEn: string[];
  itemSlugs: string[];
  categorySlugs: string[];
  sourceType: FaultCodeSourceType;
  sourceNote: string;
  sourceUrl: string | null;
}

export type ImportProblem = FaultCodeProblem | 'BRAND_REQUIRED' | 'MODEL_REQUIRED' | 'BRAND_KIND_INVALID' | 'DUPLICATE_IN_FILE';

const cell = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

/** One sheet row parsed and validated (row = spreadsheet row number, header is row 1). */
export function parseImportRow(raw: ImportRaw): { parsed: ImportRowParsed | null; problems: ImportProblem[] } {
  const problems: ImportProblem[] = [];
  const brandName = cell(raw.brand, LIMITS.name);
  const modelName = cell(raw.model, LIMITS.name);
  if (!brandName || !toSlug(brandName) || RESERVED_BRAND_SLUGS.has(toSlug(brandName))) problems.push('BRAND_REQUIRED');
  if (!modelName || !toSlug(modelName)) problems.push('MODEL_REQUIRED');
  const kindRaw = cell(raw.brand_kind, 16).toUpperCase() || 'CONTROL';
  if (!(FAULT_BRAND_KINDS as readonly string[]).includes(kindRaw)) problems.push('BRAND_KIND_INVALID');
  const sourceType = cell(raw.source_type, 40).toUpperCase();
  const input: FaultCodeInput = {
    code: String(raw.code ?? ''),
    meaningAr: String(raw.meaning_ar ?? ''),
    meaningEn: String(raw.meaning_en ?? ''),
    sourceType,
    sourceNote: String(raw.source_note ?? ''),
    sourceUrl: String(raw.source_url ?? ''),
  };
  problems.push(...validateFaultCode(input));
  if (problems.length) return { parsed: null, problems };
  const version = cell(raw.version, LIMITS.version) || null;
  const code = normalizeCode(input.code);
  return {
    problems,
    parsed: {
      brandName,
      brandSlug: toSlug(brandName),
      brandKind: kindRaw as FaultBrandKind,
      modelName,
      // The version is part of the model's identity: "MCTC-NICE 3000" v2 is not v3.
      modelSlug: toSlug(version ? `${modelName} ${version}` : modelName),
      version,
      code,
      codeSlug: codeToSlug(code),
      meaningAr: input.meaningAr.trim(),
      meaningEn: String(input.meaningEn ?? '').trim() || null,
      causesAr: toLines(raw.causes_ar),
      causesEn: toLines(raw.causes_en),
      checkStepsAr: toLines(raw.check_steps_ar),
      checkStepsEn: toLines(raw.check_steps_en),
      itemSlugs: toLines(raw.related_item_slugs).slice(0, LIMITS.related),
      categorySlugs: toLines(raw.related_category_slugs).slice(0, LIMITS.related),
      sourceType: sourceType as FaultCodeSourceType,
      sourceNote: input.sourceNote.trim(),
      sourceUrl: String(input.sourceUrl ?? '').trim() || null,
    },
  };
}

/** Marks every repeat of the same brand/model/code in one file (the first one wins). */
export function markDuplicates(rows: Array<{ parsed: ImportRowParsed | null; problems: ImportProblem[] }>): void {
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.parsed) continue;
    const key = `${r.parsed.brandSlug}|${r.parsed.modelSlug}|${r.parsed.codeSlug}`;
    if (seen.has(key)) {
      r.problems.push('DUPLICATE_IN_FILE');
      r.parsed = null;
    } else seen.add(key);
  }
}
