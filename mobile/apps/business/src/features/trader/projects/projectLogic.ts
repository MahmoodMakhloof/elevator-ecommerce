/**
 * Project-order rules (backend project-orders.service VALID_STATUS_TRANSITIONS):
 * PENDING → CONFIRMED → SHIPPED → DELIVERED; CANCELLED from any non-terminal
 * status; a failed delivery can be reported only while SHIPPED (it cancels).
 */

import type { traderApi } from '@montra/core';
import type { StepState } from '../shared/Steps';
import { toAmount } from '../shared/format';

export type ProjectAction = 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

const NEXT: Record<string, ProjectAction> = {
  PENDING: 'CONFIRMED',
  CONFIRMED: 'SHIPPED',
  PROCESSING: 'SHIPPED', // legacy status, treated as confirmed
  SHIPPED: 'DELIVERED',
};

export function nextAction(status: string | null | undefined): ProjectAction | null {
  return (status && NEXT[status]) || null;
}

export function canCancel(status: string | null | undefined): boolean {
  return status === 'PENDING' || status === 'CONFIRMED' || status === 'PROCESSING' || status === 'SHIPPED';
}

export function canReportFailure(status: string | null | undefined): boolean {
  return status === 'SHIPPED';
}

export type ProjectFilter = 'all' | 'active' | 'done' | 'cancelled';
export const PROJECT_FILTERS: ProjectFilter[] = ['all', 'active', 'done', 'cancelled'];

export function filterOf(p: traderApi.TraderProject): Exclude<ProjectFilter, 'all'> {
  const s = p.order?.status;
  if (s === 'DELIVERED') return 'done';
  if (s === 'CANCELLED' || (!p.order && p.status === 'CANCELLED')) return 'cancelled';
  return 'active';
}

export function progress(status: string): Array<StepState> {
  const order = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED'];
  if (status === 'CANCELLED') return ['failed', 'upcoming', 'upcoming', 'upcoming'];
  const idx = order.indexOf(status === 'PROCESSING' ? 'CONFIRMED' : status);
  return order.map((_, i) => (i < idx || status === 'DELIVERED' ? 'done' : i === idx ? 'current' : 'upcoming'));
}

/** My price per line: supplierPrice (new API) or unitPrice (older). */
export function linePrices(line: traderApi.ProjectOrderLine): { unit: number; total: number } {
  const unit = toAmount(line.supplierPrice ?? line.unitPrice);
  const total = line.supplierSubtotal != null || line.totalPrice != null ? toAmount(line.supplierSubtotal ?? line.totalPrice) : unit * line.quantity;
  return { unit, total };
}
