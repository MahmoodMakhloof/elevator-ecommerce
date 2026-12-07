import { DECLINE_REASON_NONE, MarketDeclineReasonsService, declineReasonBreakdown } from './market-decline-reasons';

describe('market decline reasons (admin analytics)', () => {
  it('zero-fills every known reason in a fixed order, NONE for declines without one', () => {
    const out = declineReasonBreakdown([
      { reason: 'PRICE_UNKNOWN', n: BigInt(1) as unknown },
      { reason: 'OUT_OF_STOCK', n: 3 },
      { reason: null, n: 4 },
    ]);
    expect(out.total).toBe(8);
    expect(out.byReason.map((r) => r.reason)).toEqual(['OUT_OF_STOCK', 'NOT_MY_CATEGORY', 'PRICE_UNKNOWN', 'OTHER', DECLINE_REASON_NONE]);
    expect(out.byReason.map((r) => r.count)).toEqual([3, 0, 1, 0, 4]);
    expect(out.byReason[0].pct).toBe(37.5);
    expect(out.byReason[1].pct).toBe(0);
  });

  it('nothing declined: total 0 and no percentages', () => {
    const out = declineReasonBreakdown([]);
    expect(out.total).toBe(0);
    expect(out.byReason.every((r) => r.count === 0 && r.pct === null)).toBe(true);
  });

  it('keeps an unexpected stored reason at the end instead of dropping it', () => {
    const out = declineReasonBreakdown([{ reason: 'LEGACY', n: 2 }, { reason: '', n: 1 }]);
    expect(out.byReason[out.byReason.length - 1]).toEqual({ reason: 'LEGACY', count: 2, pct: 66.7 });
    expect(out.byReason.find((r) => r.reason === DECLINE_REASON_NONE)!.count).toBe(1);
  });

  it('reads the window by declinedAt and filters notes by the request country', async () => {
    const queryRaw = jest.fn().mockResolvedValue([{ reason: 'OTHER', n: 2 }]);
    const findMany = jest.fn().mockResolvedValue([
      { declinedAt: new Date('2026-12-02T10:00:00Z'), declineReason: 'OTHER', declineNote: 'القطعة متوقفة', trader: { id: 't1', companyName: 'ش' }, request: { id: 'r1', reference: 'R-1', title: 'باب', countryCode: 'EG' } },
    ]);
    const svc = new MarketDeclineReasonsService({ $queryRaw: queryRaw, partRequestDispatch: { findMany } } as any);
    const out = await svc.breakdown({ from: '2026-12-01', to: '2026-12-06', countryCode: 'EG' }, new Date('2026-12-07T00:00:00Z'));
    expect(out.window).toEqual({ from: '2026-12-01', to: '2026-12-06', days: 6, countryCode: 'EG' });
    expect(out.total).toBe(2);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { declinedAt: { gte: new Date('2026-12-01T00:00:00Z'), lt: new Date('2026-12-07T00:00:00Z') }, declineNote: { not: null }, request: { countryCode: 'EG' } },
      take: 20,
    }));
    expect(out.notes[0]).toEqual(expect.objectContaining({ reason: 'OTHER', note: 'القطعة متوقفة' }));
  });
});
