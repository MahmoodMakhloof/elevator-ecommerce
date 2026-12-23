/**
 * «طلباتي» (docs/UX_IA.md §1): one list of everything the customer asked for,
 * merged client-side from the list endpoints the dedicated screens already use.
 * Each source loads its first page only; the per-type filter offers «عرض الكل»
 * to the existing full list screen (paging, tabs, actions stay there).
 *
 * allSettled: one failing module never blanks the list; all failing at once is
 * surfaced as the screen error (a connectivity problem).
 */

import {
  contractsApi,
  marketApi,
  projectsApi,
  servicesApi,
  storeApi,
  tendersApi,
  usedApi,
  useApi,
  type PartRequestSummary,
} from '@montra/core';
import { groupRequests } from '../market/batches';

export type ActivityKind = 'request' | 'order' | 'job' | 'tender' | 'cabin' | 'contract' | 'service' | 'maintenance' | 'project' | 'used' | 'return';

export type ActivityItem =
  /** v11: `batch` holds every loaded request of one batch (shown as one row); `data` is its newest. */
  | { kind: 'request'; key: string; at: string; data: PartRequestSummary; batch?: { batchId: string; size: number; requests: PartRequestSummary[] } }
  | { kind: 'order'; key: string; at: string; data: storeApi.StoreOrder }
  | { kind: 'job'; key: string; at: string; data: servicesApi.JobSummary }
  | { kind: 'tender'; key: string; at: string; data: tendersApi.MyTenderRow }
  | { kind: 'cabin'; key: string; at: string; data: projectsApi.CabinOrder }
  | { kind: 'contract'; key: string; at: string; data: contractsApi.Contract }
  | { kind: 'service'; key: string; at: string; data: projectsApi.ServiceRequest }
  | { kind: 'maintenance'; key: string; at: string; data: projectsApi.MaintenanceContract }
  | { kind: 'project'; key: string; at: string; data: projectsApi.ProjectSummary }
  | { kind: 'used'; key: string; at: string; data: usedApi.Listing }
  | { kind: 'return'; key: string; at: string; data: storeApi.StoreReturn };

/** The types to pick from, in display order. `kinds` are the sources each one merges. */
export const ACTIVITY_FILTERS = [
  { id: 'all', kinds: ['request', 'order', 'job', 'tender', 'cabin', 'contract', 'service', 'maintenance'] },
  { id: 'parts', kinds: ['request'], seeAll: '/request' },
  { id: 'store', kinds: ['order'], seeAll: '/shop/orders' },
  { id: 'technicians', kinds: ['job'], seeAll: '/technicians/jobs' },
  { id: 'tenders', kinds: ['tender'], seeAll: '/tender' },
  { id: 'cabins', kinds: ['cabin'], seeAll: '/project/cabin-orders' },
  { id: 'contracts', kinds: ['contract'], seeAll: '/technicians/contracts' },
  { id: 'services', kinds: ['service', 'maintenance'], seeAll: '/project/services' },
  { id: 'projects', kinds: ['project'], seeAll: '/project/list' },
  { id: 'used', kinds: ['used'], seeAll: '/used/mine' },
  { id: 'returns', kinds: ['return'], seeAll: '/shop/returns' },
] as const satisfies ReadonlyArray<{ id: string; kinds: readonly ActivityKind[]; seeAll?: string }>;

export type ActivityFilterId = (typeof ACTIVITY_FILTERS)[number]['id'];

/**
 * What every Home adds to the price requests it already loads: the other kinds that can wait for
 * the customer (a technician's or a company's offers, a transfer, a contract to accept).
 */
export const HOME_KINDS: readonly ActivityKind[] = ['order', 'job', 'tender', 'cabin', 'contract'];

const PAGE = 20;
const latest = (...dates: Array<string | null | undefined>): string => dates.filter((d): d is string => !!d).sort().pop() ?? '';

/** Loads one source and maps it to rows stamped with their latest activity. */
async function load(kind: ActivityKind, signal: AbortSignal): Promise<ActivityItem[]> {
  switch (kind) {
    case 'request':
      // v11: one row per batch (requests sent together from the cart).
      return groupRequests((await marketApi.listMyRequests({ page: 1, limit: PAGE })).items).map((row) =>
        row.kind === 'batch'
          ? {
              kind,
              key: `${kind}:${row.key}`,
              at: latest(...row.requests.map((d) => latest(d.createdAt, d.extendedAt))),
              data: row.requests[0],
              batch: { batchId: row.batchId, size: row.size, requests: row.requests },
            }
          : { kind, key: `${kind}:${row.request.id}`, at: latest(row.request.createdAt, row.request.extendedAt), data: row.request },
      );
    case 'order':
      return (await storeApi.listOrders(signal)).map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.updatedAt), data: d }));
    case 'job':
      return (await servicesApi.listMyJobs({ page: 1, limit: PAGE }, signal)).items.map((d) => ({ kind, key: `${kind}:${d.id}`, at: d.createdAt, data: d }));
    case 'tender':
      return (await tendersApi.mine()).items.map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.awardedAt), data: d }));
    case 'cabin':
      return (await projectsApi.cabinOrders(signal)).map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.shippedAt, d.deliveredAt), data: d }));
    case 'contract':
      return (await contractsApi.myContracts({ page: 1 }, signal)).items.map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.acceptedAt, d.cancelledAt), data: d }));
    case 'service':
      return (await projectsApi.serviceRequests(signal)).map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.updatedAt), data: d }));
    case 'maintenance':
      return (await projectsApi.maintenanceContracts(signal)).map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.pausedAt, d.cancelledAt), data: d }));
    case 'project':
      return (await projectsApi.listProjects(signal)).map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.updatedAt), data: d }));
    case 'used':
      return (await usedApi.mine({ page: 1, limit: PAGE }, signal)).items.map((d) => ({ kind, key: `${kind}:${d.id}`, at: latest(d.createdAt, d.publishedAt), data: d }));
    case 'return':
      return (await storeApi.listReturns(signal)).map((d) => ({
        kind,
        key: `${kind}:${d.id}`,
        at: latest(d.requestedAt, d.reviewedAt, d.approvedAt, d.completedAt),
        data: d,
      }));
  }
}

export interface ActivityData {
  items: ActivityItem[];
  /** Some sources failed (the rest are shown). */
  partial: boolean;
  /** A source filled its first page, so older entries may exist: no totals, and a word on where the rest is. */
  more: boolean;
}

/** The sources that load one page (the others answer with their whole list). */
const PAGED: readonly ActivityKind[] = ['request', 'job', 'tender', 'contract', 'used'];

/** Merged, newest-activity-first rows for the given sources. */
export function useMyActivity(kinds: readonly ActivityKind[], enabled: boolean) {
  const signature = kinds.join(',');
  return useApi<ActivityData>(
    async (signal) => {
      const results = await Promise.allSettled(kinds.map((k) => load(k, signal)));
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (rejected.length === results.length && rejected.length > 0) throw rejected[0].reason;
      const items = results
        .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
        .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
      const more = kinds.some((k) => {
        if (!PAGED.includes(k)) return false;
        const own = items.filter((i) => i.kind === k);
        // A batch is one row for several loaded requests.
        return own.reduce((n, i) => n + (i.kind === 'request' ? (i.batch?.requests.length ?? 1) : 1), 0) >= PAGE;
      });
      return { items, partial: rejected.length > 0, more };
    },
    [signature],
    { enabled },
  );
}
