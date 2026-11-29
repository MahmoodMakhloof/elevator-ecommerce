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
