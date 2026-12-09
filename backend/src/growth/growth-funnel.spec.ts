import { summarizeFunnel, summarizeReplyChannels, type FunnelFact } from './growth-funnel';

const at = (s: string) => new Date(s);
const MIN = 60_000;
const now = at('2026-12-09T12:00:00Z');
const order = ['QR', 'WHATSAPP', 'DIRECT'] as const;

function f(p: Partial<FunnelFact> & { created: string; firstMin?: number | null }): FunnelFact {
  const created = at(p.created);
  return {
    channel: 'DIRECT', regionId: null, createdAt: created,
    firstValidAt: p.firstMin == null ? null : new Date(created.getTime() + p.firstMin * MIN),
    bought: false, dealAmount: null, dealCurrency: null, dealMargin: null, dealSource: null,
    ...p,
  } as FunnelFact;
}

describe('summarizeFunnel', () => {
  const facts: FunnelFact[] = [
    f({ created: '2026-12-01T10:00:00Z', channel: 'WHATSAPP', regionId: 'cairo', firstMin: 20, bought: true, dealAmount: 1000, dealCurrency: 'EGP', dealSource: 'PROMPT' }),
    f({ created: '2026-12-02T10:00:00Z', channel: 'WHATSAPP', regionId: 'cairo', firstMin: 90, bought: true, dealAmount: 3000, dealCurrency: 'EGP', dealMargin: 300, dealSource: 'CONCIERGE' }),
    f({ created: '2026-12-03T10:00:00Z', channel: 'QR', regionId: 'giza', firstMin: null }),
    // young request without an offer yet: pending, left out of the percentage
    f({ created: '2026-12-09T11:30:00Z', channel: 'QR', regionId: 'giza', firstMin: null }),
    f({ created: '2026-12-04T10:00:00Z', channel: 'QR', regionId: null, firstMin: 10, bought: true, dealAmount: 50, dealCurrency: 'SAR', dealSource: 'PROMPT' }),
  ];
  const s = summarizeFunnel(facts, { now, firstOfferMinutes: 60, channelOrder: order });

  it('counts the stages per channel in the given order', () => {
    expect(s.byChannel.map((c) => c.key)).toEqual(['QR', 'WHATSAPP']);
    const wa = s.byChannel.find((c) => c.key === 'WHATSAPP')!;
    expect([wa.requests, wa.withOffer, wa.bought]).toEqual([2, 2, 2]);
    expect(wa.fastFirst).toBe(1); // 20 min yes, 90 min no
    expect(wa.fastFirstPct).toBe(50);
    expect(wa.contacts).toBeNull();
  });

  it('keeps a young request without a fast offer out of the fast percentage', () => {
    const qr = s.byChannel.find((c) => c.key === 'QR')!;
    expect(qr.requests).toBe(3);
    expect(qr.fastFirst).toBe(1);
    expect(qr.fastFirstSettled).toBe(2); // the 11:30 request is still inside the 60 min window
    expect(qr.fastFirstPct).toBe(50);
  });

  it('groups by governorate, biggest first, with an unknown bucket', () => {
    expect(s.byRegion.map((r) => [r.key, r.requests])).toEqual([['cairo', 2], ['giza', 2], ['', 1]]);
  });

  it('sums deal value per currency without mixing them, and margin only from concierge deals', () => {
    expect(s.deals.count).toBe(3);
    expect(s.deals.value).toEqual([{ currency: 'EGP', amount: 4000 }, { currency: 'SAR', amount: 50 }]);
    expect(s.deals.average).toEqual([{ currency: 'EGP', amount: 2000 }, { currency: 'SAR', amount: 50 }]);
    expect(s.deals.conciergeCount).toBe(1);
    expect(s.deals.conciergeValue).toEqual([{ currency: 'EGP', amount: 3000 }]);
    expect(s.deals.margin).toEqual([{ currency: 'EGP', amount: 300 }]);
  });

  it('handles no requests', () => {
    const e = summarizeFunnel([], { now, firstOfferMinutes: 60, channelOrder: order });
    expect(e.total.requests).toBe(0);
    expect(e.total.fastFirstPct).toBeNull();
    expect(e.deals.value).toEqual([]);
  });
});

describe('summarizeReplyChannels', () => {
  it('splits link vs app with share and minutes', () => {
    const r = summarizeReplyChannels([
      { via: 'LINK', replies: 3, traders: 2, avgSecs: 600 },
      { via: 'APP', replies: 9, traders: 4, avgSecs: 5400 },
    ]);
    expect(r.linkSharePct).toBe(25);
    expect(r.link.avgReplyMinutes).toBe(10);
    expect(r.app.avgReplyMinutes).toBe(90);
  });
  it('is empty-safe', () => {
    const r = summarizeReplyChannels([]);
    expect(r.linkSharePct).toBeNull();
    expect(r.link).toEqual({ replies: 0, traders: 0, avgReplyMinutes: null });
  });
});
