import { TRADER_DEAL_REPORT_SELECT, traderDealReport, type TraderDealReport } from './market-deals';

/**
 * The trader's own «هل تمت الصفقة؟» answers (POST /trader/market/offers/:offerId/deal)
 * for a page of open-market deal rows, in ONE query: the offers of those
 * requests by those traders that carry a report, each with its earliest
 * reported reveal (the row reportTraderDeal writes). Keyed `requestId:traderId`.
 */
export const dealReportKey = (requestId: string, traderId: string) => `${requestId}:${traderId}`;

interface OfferDb {
  partOffer: { findMany: (args: any) => Promise<any[]> };
}

export async function traderDealReportsFor(
  db: OfferDb,
  rows: Array<{ requestId?: string | null; traderId?: string | null }>,
): Promise<Map<string, TraderDealReport>> {
  const pairs = rows.filter((r): r is { requestId: string; traderId: string } => !!r.requestId && !!r.traderId);
  const out = new Map<string, TraderDealReport>();
  if (!pairs.length) return out;
  const reported = { traderReportedAt: { not: null } };
  const offers = await db.partOffer.findMany({
    where: {
      requestId: { in: [...new Set(pairs.map((p) => p.requestId))] },
      traderId: { in: [...new Set(pairs.map((p) => p.traderId))] },
      reveals: { some: reported },
    },
    select: {
      requestId: true,
      traderId: true,
      currency: true,
      reveals: { where: reported, orderBy: { createdAt: 'asc' }, take: 1, select: TRADER_DEAL_REPORT_SELECT },
    },
  });
  for (const o of offers) {
    const report = traderDealReport(o.reveals?.[0], o.currency);
    if (report) out.set(dealReportKey(o.requestId, o.traderId), report);
  }
  return out;
}

/** The report for one deal row: only for the trader the customer named, else null. */
export function traderReportOf(
  reports: Map<string, TraderDealReport>,
  row: { requestId?: string | null; traderId?: string | null },
): TraderDealReport | null {
  return row.requestId && row.traderId ? reports.get(dealReportKey(row.requestId, row.traderId)) ?? null : null;
}
