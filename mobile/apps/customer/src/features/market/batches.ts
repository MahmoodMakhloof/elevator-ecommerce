/**
 * v11 «طلباتي»: requests sent together (one batch from the cart) show as ONE
 * row. Pure grouping of a loaded page: the group sits where its newest loaded
 * request was; `size` is the server's batchSize (siblings may be on a later page).
 */

import type { PartRequestSummary } from '@montra/core';

export type RequestRow =
  | { kind: 'single'; key: string; request: PartRequestSummary }
  | { kind: 'batch'; key: string; batchId: string; size: number; requests: PartRequestSummary[] };

/** Is this request part of a real batch (2+ requests)? */
export const inBatch = (r: Pick<PartRequestSummary, 'batchId' | 'batchSize'>): r is { batchId: string; batchSize?: number | null } =>
  typeof r.batchId === 'string' && r.batchId.length > 0 && (r.batchSize ?? 2) > 1;

export function groupRequests(items: PartRequestSummary[]): RequestRow[] {
  const rows: RequestRow[] = [];
  const groups = new Map<string, Extract<RequestRow, { kind: 'batch' }>>();
  for (const r of items) {
    if (!inBatch(r)) {
      rows.push({ kind: 'single', key: r.id, request: r });
      continue;
    }
    const g = groups.get(r.batchId);
    if (g) {
      g.requests.push(r);
      g.size = Math.max(g.size, g.requests.length);
      continue;
    }
    const row = { kind: 'batch' as const, key: `batch:${r.batchId}`, batchId: r.batchId, size: Math.max(r.batchSize ?? 1, 1), requests: [r] };
    groups.set(r.batchId, row);
    rows.push(row);
  }
  return rows;
}
