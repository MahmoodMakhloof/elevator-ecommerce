/**
 * GET /traders/me/analytics for a team member whose role may not read money
 * (SALES): the same analytics with every revenue / amount figure removed —
 * order counts, fulfilment, top items by quantity, customers by order count,
 * ratings and listings stay (security review of team access).
 *
 * Pure: unit-tested in analytics-view.spec.ts.
 */

/** Money keys, removed wherever they appear (trends, top items/categories/customers, recent orders). */
export const REVENUE_KEYS = ['revenue', 'totalSpent', 'supplierAmount', 'averageOrderValue', 'commissionOwed', 'balance'] as const;

function strip(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(strip);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if ((REVENUE_KEYS as readonly string[]).includes(k)) continue;
    out[k] = strip(v);
  }
  return out;
}

export function withoutRevenue<T extends Record<string, any>>(analytics: T): Record<string, unknown> {
  // The whole financial summary is money (sales, growth of sales, dues, balance).
  const { financialSummary: _money, ...rest } = analytics;
  return strip(rest) as Record<string, unknown>;
}
