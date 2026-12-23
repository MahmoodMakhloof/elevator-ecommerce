/**
 * What is in motion on every Home, newest first: the price requests (they keep their own words:
 * best price, stage, new offers) and everything else of «طلباتي» that is open or waits for an
 * answer (a technician's or a company's offers, store orders, tenders, cabins, contracts).
 * Pure, so the split and the counts are tested (motion.test.mjs).
 */

import type { PartRequestSummary } from '@montra/core';
import type { ActivityItem } from '../orders/activity';
import type { ActivityView } from '../orders/describe';

export type MotionEntry =
  | { kind: 'request'; key: string; at: string; item: PartRequestSummary }
  | { kind: 'other'; key: string; at: string; view: ActivityView };

export interface Motion {
  /** «يحتاج ردك». */
  reply: MotionEntry[];
  /** «طلباتك الجارية». */
  running: MotionEntry[];
  /** Offers to compare, and on how many requests: «وصلتك 4 عروض على طلبين». */
  offers: { count: number; on: number };
  /** Open and still without an offer: price requests, and requests for a technician or a company. */
  waiting: { requests: number; jobs: number };
}

const newest = (a: MotionEntry, b: MotionEntry) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

export function buildMotion({
  needsReply,
  open,
  others,
}: {
  /** Price requests that wait for the customer. */
  needsReply: PartRequestSummary[];
  /** Every open price request. */
  open: PartRequestSummary[];
  others: ReadonlyArray<{ item: ActivityItem; view: ActivityView }>;
}): Motion {
  const asked = new Set(needsReply.map((r) => r.id));
  const request = (item: PartRequestSummary): MotionEntry => ({
    kind: 'request',
    key: `request:${item.id}`,
    at: item.extendedAt && item.extendedAt > item.createdAt ? item.extendedAt : item.createdAt,
    item,
  });
  const rows = (group: ActivityView['group']): MotionEntry[] =>
    others.filter((o) => o.view.group === group).map(({ item, view }) => ({ kind: 'other', key: item.key, at: item.at, view }));

  const reply = [...needsReply.map(request), ...rows('reply')].sort(newest);
  const quiet = open.filter((r) => !asked.has(r.id));
  const counts = reply.map((e) => (e.kind === 'request' ? e.item.offersCount : (e.view.ask?.offers ?? 0))).filter((n) => n > 0);
  return {
    reply,
    running: [...quiet.map(request), ...rows('running')].sort(newest),
    offers: { count: counts.reduce((n, c) => n + c, 0), on: counts.length },
    waiting: {
      requests: quiet.filter((r) => !r.offersCount).length,
      jobs: others.filter((o) => o.item.kind === 'job' && o.view.group === 'running').length,
    },
  };
}
