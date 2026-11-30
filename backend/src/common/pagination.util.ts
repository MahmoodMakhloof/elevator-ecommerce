import { BadRequestException } from '@nestjs/common';

/**
 * Opt-in pagination for list endpoints that historically return a plain array
 * (the web portals depend on that shape). A request WITH `page` gets
 * `{ items, total, page, limit }`; a request without it keeps the array.
 *
 * Read from individual `@Query('page')` / `@Query('limit')` params on purpose:
 * a whole-query DTO would make the global `forbidNonWhitelisted` pipe reject
 * any other query param existing clients already send.
 */

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export interface PageRequest {
  page: number;
  limit: number;
  skip: number;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

function isBlank(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

function positiveInt(name: string, v: unknown, max?: number): number {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  if (!/^\d+$/.test(s)) throw new BadRequestException(`${name} must be a positive integer`);
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 1) throw new BadRequestException(`${name} must be a positive integer`);
  if (max !== undefined && n > max) throw new BadRequestException(`${name} must not be greater than ${max}`);
  return n;
}

/**
 * Validates `page`/`limit` (limit ≤ 100). Returns null when `page` is absent
 * (plain-array response); `limit` alone is still validated but ignored.
 */
export function parsePageQuery(page?: unknown, limit?: unknown): PageRequest | null {
  const l = isBlank(limit) ? DEFAULT_PAGE_LIMIT : positiveInt('limit', limit, MAX_PAGE_LIMIT);
  if (isBlank(page)) return null;
  const p = positiveInt('page', page);
  return { page: p, limit: l, skip: (p - 1) * l };
}

/** Optional cap (e.g. `limit` on a non-paginated list): undefined when absent. */
export function parseOptionalLimit(limit?: unknown, max = MAX_PAGE_LIMIT): number | undefined {
  return isBlank(limit) ? undefined : positiveInt('limit', limit, max);
}

export function paged<T>(items: T[], total: number, req: PageRequest): Paged<T> {
  return { items, total, page: req.page, limit: req.limit };
}

// ------------------------------------------------------- search + status tabs

/** Paged answer plus per-status totals for the tabs (`all` = every status). */
export interface PagedWithCounts<T> extends Paged<T> {
  counts: Record<string, number>;
}

export const LIST_SEARCH_MAX_LENGTH = 100;
export const LIST_SEARCH_MAX_WORDS = 5;
export const LIST_SEARCH_MAX_WORD_LENGTH = 50;

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits → ASCII, so order numbers and phones match. */
function asciiDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/**
 * `search` query param → words that must ALL match (each against any of the
 * list's fields). Absent/blank → []. 400 when it is not a single string or is
 * longer than 100 characters; otherwise at most 5 words of ≤ 50 characters
 * (extra words are dropped, as on `available-items`).
 */
export function parseSearchWords(search?: unknown): string[] {
  if (search === undefined || search === null) return [];
  if (typeof search !== "string") throw new BadRequestException("search must be a single string");
  const s = search.trim();
  if (s.length > LIST_SEARCH_MAX_LENGTH) {
    throw new BadRequestException(`search must not be longer than ${LIST_SEARCH_MAX_LENGTH} characters`);
  }
  return asciiDigits(s)
    .split(/\s+/)
    .map((w) => w.slice(0, LIST_SEARCH_MAX_WORD_LENGTH))
    .filter(Boolean)
    .slice(0, LIST_SEARCH_MAX_WORDS);
}

/**
 * `status` query param: one value, a comma-separated list (`ASSIGNED,ACCEPTED`)
 * or the param repeated. Absent/blank → undefined; any unknown value → 400.
 * Returned de-duplicated in the caller's enum order.
 */
export function parseStatusList<S extends string>(status: unknown, allowed: readonly S[], name = "status"): S[] | undefined {
  if (status === undefined || status === null) return undefined;
  const raw = Array.isArray(status) ? status : [status];
  if (raw.some((v) => typeof v !== "string")) throw new BadRequestException(`${name} must be a string`);
  const parts = (raw as string[]).flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
  if (!parts.length) return undefined;
  const unknown = parts.filter((p) => !(allowed as readonly string[]).includes(p));
  if (unknown.length) {
    throw new BadRequestException(`Unknown ${name}: ${unknown.slice(0, 3).join(", ")}. Allowed: ${allowed.join(", ")}`);
  }
  return allowed.filter((s) => parts.includes(s));
}

/** Optional boolean flag: true/1, false/0; absent/blank → undefined; anything else → 400. */
export function parseBooleanFlag(name: string, value: unknown): boolean | undefined {
  if (isBlank(value)) return undefined;
  const s = typeof value === "string" ? value.trim().toLowerCase() : typeof value === "boolean" ? String(value) : null;
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  throw new BadRequestException(`${name} must be true or false`);
}

/**
 * Turns a Prisma `groupBy({ by: ['status'], _count: { _all: true } })` answer
 * into `{ [status]: n, all }`: every status in `statuses` gets a key (0 when
 * absent) and `all` sums them.
 */
export function statusCounts(
  groups: Array<{ status: string; _count: { _all: number } | number | null | undefined }>,
  statuses: readonly string[],
): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const s of statuses) counts[s] = 0;
  for (const g of groups ?? []) {
    if (!statuses.includes(g.status)) continue;
    const n = typeof g._count === "number" ? g._count : g._count?._all ?? 0;
    counts[g.status] += n;
    counts.all += n;
  }
  return counts;
}

/** Total for a status filter, read off the counts (saves a COUNT query). */
export function totalFromCounts(counts: Record<string, number>, filter?: readonly string[]): number {
  if (!filter?.length) return counts.all ?? 0;
  return filter.reduce((n, s) => n + (counts[s] ?? 0), 0);
}

export function pagedWithCounts<T>(items: T[], total: number, req: PageRequest, counts: Record<string, number>): PagedWithCounts<T> {
  return { items, total, page: req.page, limit: req.limit, counts };
}
