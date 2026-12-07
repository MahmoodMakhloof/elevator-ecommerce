import { cleanDealAnswer, dealKpis, dealPromptDue, isFinalOutcome, showDealCard, usedDealPromptDue } from './market-deals';

const H = 3_600_000;
const t0 = new Date('2026-12-01T10:00:00Z');
const at = (h: number) => new Date(t0.getTime() + h * H);
const base = { firstRevealAt: t0, status: 'OPEN', expiresAt: at(72), closedAt: null, dealAskCount: 0, dealAskedAt: null, outcome: null };

describe('dealPromptDue', () => {
  it('waits 24 h after the first reveal', () => {
    expect(dealPromptDue(base, at(23))).toBe(false);
    expect(dealPromptDue(base, at(24))).toBe(true);
  });
  it('asks right away when the request is closed or expired', () => {
    expect(dealPromptDue({ ...base, status: 'CLOSED', closedAt: at(2) }, at(3))).toBe(true);
    expect(dealPromptDue({ ...base, expiresAt: at(5) }, at(6))).toBe(true);
  });
  it('never after a final answer or for a cancelled request', () => {
    expect(dealPromptDue({ ...base, outcome: 'BOUGHT' }, at(48))).toBe(false);
    expect(dealPromptDue({ ...base, status: 'CANCELLED', closedAt: at(1) }, at(48))).toBe(false);
  });
  it('asks a second time only when the request ends after the first ask', () => {
    const asked = { ...base, dealAskCount: 1, dealAskedAt: at(24) };
    expect(dealPromptDue(asked, at(30))).toBe(false);
    expect(dealPromptDue({ ...asked, outcome: 'NOT_YET', status: 'EXPIRED', closedAt: at(72) }, at(73))).toBe(true);
    expect(dealPromptDue({ ...asked, status: 'CLOSED', closedAt: at(10) }, at(30))).toBe(false);
    expect(dealPromptDue({ ...asked, dealAskCount: 2, status: 'EXPIRED', closedAt: at(72) }, at(73))).toBe(false);
  });
});

describe('dealPromptDue without a reveal', () => {
  const none = { ...base, firstRevealAt: null };
  it('does not ask while the request is open', () => {
    expect(dealPromptDue(none, at(48))).toBe(false);
  });
  it('asks once as soon as a request with offers ends', () => {
    expect(dealPromptDue({ ...none, status: 'CLOSED', closedAt: at(10) }, at(11))).toBe(true);
    expect(dealPromptDue({ ...none, expiresAt: at(5) }, at(6))).toBe(true);
    expect(dealPromptDue({ ...none, status: 'CLOSED', closedAt: at(10), dealAskCount: 1, dealAskedAt: at(11) }, at(80))).toBe(false);
    expect(dealPromptDue({ ...none, status: 'CLOSED', closedAt: at(10), outcome: 'NOT_YET' }, at(11))).toBe(false);
  });
  it('waits a day after an expiry without offers (the repost notice goes first)', () => {
    const expired = { ...none, status: 'EXPIRED', closedAt: at(72), hasOffers: false };
    expect(dealPromptDue(expired, at(80))).toBe(false);
    expect(dealPromptDue(expired, at(96))).toBe(true);
  });
  it('never asks about requests that ended long ago', () => {
    expect(dealPromptDue({ ...none, status: 'CLOSED', closedAt: at(0) }, at(24 * 9))).toBe(false);
  });
});

describe('showDealCard', () => {
  it('without a reveal: only once the request has ended', () => {
    const none = { ...base, firstRevealAt: null };
    expect(showDealCard(none, at(30))).toBe(false);
    expect(showDealCard({ ...none, status: 'EXPIRED' }, at(80))).toBe(true);
    expect(showDealCard({ ...none, expiresAt: at(5) }, at(6))).toBe(true);
    expect(showDealCard({ ...none, status: 'CLOSED', outcome: 'BOUGHT_ELSEWHERE' }, at(6))).toBe(false);
    expect(showDealCard({ ...none, status: 'CANCELLED' }, at(6))).toBe(false);
  });

  it('shows after an hour, after an ask, or once ended; never after a final answer', () => {
    expect(showDealCard(base, at(0.5))).toBe(false);
    expect(showDealCard(base, at(1))).toBe(true);
    expect(showDealCard({ ...base, dealAskCount: 1 }, at(0.1))).toBe(true);
    expect(showDealCard({ ...base, status: 'CLOSED' }, at(0.1))).toBe(true);
    expect(showDealCard({ ...base, outcome: 'GAVE_UP' }, at(30))).toBe(false);
    expect(showDealCard({ ...base, outcome: 'NOT_YET' }, at(30))).toBe(true);
  });
});

describe('cleanDealAnswer', () => {
  it('needs a revealed trader for BOUGHT (the only one is picked by default)', () => {
    expect(cleanDealAnswer({ outcome: 'BOUGHT' }, ['t1', 't2'])).toEqual({ ok: false, code: 'TRADER_REQUIRED' });
    expect(cleanDealAnswer({ outcome: 'BOUGHT', traderId: 't3' }, ['t1'])).toEqual({ ok: false, code: 'TRADER_NOT_REVEALED' });
    expect(cleanDealAnswer({ outcome: 'bought' }, ['t1'])).toEqual({ ok: true, outcome: 'BOUGHT', traderId: 't1', amount: null, sellerName: null });
  });
  it('rounds the amount and refuses bad ones', () => {
    expect(cleanDealAnswer({ outcome: 'BOUGHT', traderId: 't1', amount: '1,250.456' }, ['t1'], 2)).toMatchObject({ ok: true, amount: 1250.46 });
    expect(cleanDealAnswer({ outcome: 'BOUGHT_ELSEWHERE', amount: 900 }, [])).toMatchObject({ ok: true, amount: 900, traderId: null });
    expect(cleanDealAnswer({ outcome: 'BOUGHT', traderId: 't1', amount: -5 }, ['t1'])).toEqual({ ok: false, code: 'BAD_AMOUNT' });
    expect(cleanDealAnswer({ outcome: 'NOT_YET', amount: 50 }, [])).toMatchObject({ ok: true, amount: null });
    expect(cleanDealAnswer({ outcome: 'MAYBE' }, [])).toEqual({ ok: false, code: 'UNKNOWN_OUTCOME' });
  });
  it('without a reveal only bought elsewhere / gave up / not yet are accepted', () => {
    const opts = { requireTrader: true, noReveal: true };
    expect(cleanDealAnswer({ outcome: 'BOUGHT' }, [], 2, opts)).toEqual({ ok: false, code: 'NO_REVEAL_OUTCOME' });
    expect(cleanDealAnswer({ outcome: 'GAVE_UP' }, [], 2, opts)).toMatchObject({ ok: true, outcome: 'GAVE_UP' });
    expect(cleanDealAnswer({ outcome: 'NOT_YET' }, [], 2, opts)).toMatchObject({ ok: true, outcome: 'NOT_YET' });
    expect(cleanDealAnswer({ outcome: 'BOUGHT_ELSEWHERE', amount: 700 }, [], 2, opts)).toMatchObject({ ok: true, amount: 700 });
  });
  it('keeps an optional seller name on BOUGHT_ELSEWHERE only', () => {
    expect(cleanDealAnswer({ outcome: 'BOUGHT_ELSEWHERE', sellerName: '  محل   النور ' }, [])).toMatchObject({ ok: true, sellerName: 'محل النور' });
    expect(cleanDealAnswer({ outcome: 'BOUGHT_ELSEWHERE', sellerName: '   ' }, [])).toMatchObject({ ok: true, sellerName: null });
    expect(cleanDealAnswer({ outcome: 'GAVE_UP', sellerName: 'x' }, [])).toMatchObject({ ok: true, sellerName: null });
    expect((cleanDealAnswer({ outcome: 'BOUGHT_ELSEWHERE', sellerName: 'x'.repeat(400) }, []) as any).sellerName).toHaveLength(150);
  });
  it('used market: BOUGHT without a trader', () => {
    expect(cleanDealAnswer({ outcome: 'BOUGHT', amount: 10 }, [], 2, { requireTrader: false })).toMatchObject({ ok: true, traderId: null, amount: 10 });
  });
});

describe('usedDealPromptDue', () => {
  const u = { revealedAt: t0, dealAskCount: 0, dealAskedAt: null, soldAt: null, outcome: null };
  it('asks after 24 h or when the seller marks it sold', () => {
    expect(usedDealPromptDue(u, at(10))).toBe(false);
    expect(usedDealPromptDue(u, at(24))).toBe(true);
    expect(usedDealPromptDue({ ...u, soldAt: at(2) }, at(3))).toBe(true);
  });
  it('asks again when sold after the first ask; never after a final answer', () => {
    expect(usedDealPromptDue({ ...u, dealAskCount: 1, dealAskedAt: at(24), soldAt: at(30) }, at(31))).toBe(true);
    expect(usedDealPromptDue({ ...u, dealAskCount: 1, dealAskedAt: at(24) }, at(31))).toBe(false);
    expect(usedDealPromptDue({ ...u, outcome: 'BOUGHT', soldAt: at(2) }, at(30))).toBe(false);
  });
});

describe('dealKpis', () => {
  it('GMV per currency and conversion', () => {
    const k = dealKpis(
      [
        { outcome: 'BOUGHT', amount: 1000, currency: 'EGP' },
        { outcome: 'BOUGHT', amount: null, currency: 'EGP' },
        { outcome: 'BOUGHT', amount: 50, currency: 'SAR' },
        { outcome: 'GAVE_UP', amount: null, currency: null },
      ],
      8,
    );
    expect(k.answered).toBe(4);
    expect(k.byOutcome.BOUGHT).toBe(3);
    expect(k.conversionPct).toBe(75);
    expect(k.conversionOfRevealedPct).toBe(37.5);
    expect(k.answerRatePct).toBe(50);
    expect(k.gmv[0]).toEqual({ currency: 'EGP', amount: 1000, deals: 2, withAmount: 1 });
    expect(isFinalOutcome('NOT_YET')).toBe(false);
  });
});
