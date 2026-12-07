import { defaultQuietWindow } from '../common/quiet-hours';
import { awakeMsBetween, bestMatches, filterPoints, marketHint, matchScore, normalizeText, partKey, pricePointsOf, priceStats, rescueDue, searchPhrases, toCsv, tokens } from './market-match';

describe('text', () => {
  it('normalizes Arabic', () => {
    expect(normalizeText('الأُسانسير  إلى ١٠ حصان')).toBe('الاسانسير الي 10 حصان');
    expect(tokens('ماكينة المصعد Montanari')).toEqual(['ماكينه', 'مصعد', 'montanari']);
    expect(partKey('كارت  تحكم  Arkel')).toBe('كارت تحكم arkel');
  });
  it('scores overlap', () => {
    expect(matchScore('كارت تحكم', 'كارت تحكم أركل ARL-500')).toBe(1);
    expect(matchScore('كارت تحكم', 'ماكينة')).toBe(0);
    expect(matchScore('ماكينات', 'ماكينة جير')).toBe(0);
  });
  it('picks phrases and best matches', () => {
    expect(searchPhrases('طلب', [{ kind: 'SERVICE', name: 'تركيب' }, { kind: 'PART', name: 'كارت تحكم' }, { name: 'كارت تحكم' }])).toEqual(['كارت تحكم', 'تركيب', 'طلب']);
    const out = bestMatches(['كارت تحكم arkel'], [{ id: 1, t: 'كارت تحكم arkel 2' }, { id: 2, t: 'باب' }, { id: 3, t: 'كارت' }], (c) => c.t);
    expect(out.map((o) => o.id)).toEqual([1]);
  });
});

describe('rescue', () => {
  it('counts only daytime in the country', () => {
    // Cairo (UTC+2): 20:00 → 08:00 next day local has 2 awake hours (20–22).
    const from = new Date('2026-12-01T18:00:00Z');
    const to = new Date('2026-12-02T06:00:00Z');
    expect(awakeMsBetween(from, to, 'Africa/Cairo', defaultQuietWindow())).toBe(2 * 3_600_000);
  });
  it('is due after N awake hours without offers', () => {
    const r = { status: 'OPEN', offersCount: 0, hiddenAt: null, expiresAt: new Date('2026-12-05T00:00:00Z'), createdAt: new Date('2026-12-01T06:00:00Z'), staleAlertedAt: null };
    expect(rescueDue(r, 'Africa/Cairo', 6, new Date('2026-12-01T11:00:00Z'), defaultQuietWindow())).toBe(false);
    expect(rescueDue(r, 'Africa/Cairo', 6, new Date('2026-12-01T12:00:00Z'), defaultQuietWindow())).toBe(true);
    expect(rescueDue({ ...r, offersCount: 1 }, 'Africa/Cairo', 6, new Date('2026-12-01T20:00:00Z'), defaultQuietWindow())).toBe(false);
    expect(rescueDue({ ...r, staleAlertedAt: new Date() }, 'Africa/Cairo', 6, new Date('2026-12-01T20:00:00Z'), defaultQuietWindow())).toBe(false);
  });
});

describe('price intelligence', () => {
  const req = { id: 'r1', reference: 'PR-1', title: 'كارت تحكم', quantity: 2, lines: null, countryCode: 'EG' };
  it('reads options offers per unit and line offers per line (alternatives skipped)', () => {
    const p1 = pricePointsOf({ id: 'o1', traderId: 't1', currency: 'EGP', createdAt: new Date(), options: [{ price: 3000 }, { price: 2000 }], lineItems: null, request: req });
    expect(p1).toHaveLength(1);
    expect(p1[0].unitPrice).toBe(1000);
    const p2 = pricePointsOf({
      id: 'o2', traderId: 't2', currency: 'EGP', createdAt: new Date(), options: [], request: { ...req, lines: [{ no: 1, name: 'حبل 10 مم' }, { no: 2, name: 'كارت تحكم' }] },
      lineItems: [{ line: 1, unitPrice: 50 }, { line: 2, unitPrice: 900, alternative: 'كارت صيني' }],
    });
    expect(p2.map((p) => [p.key, p.unitPrice])).toEqual([['حبل 10 مم', 50]]);
  });
  it('summarizes and hints', () => {
    const mk = (price: number, i: number) => ({ key: 'كارت تحكم', name: 'كارت تحكم', unitPrice: price, currency: 'EGP', at: new Date(), countryCode: 'EG', requestId: 'r' + i, reference: 'x', traderId: 't', traderName: null });
    const pts = [100, 120, 80, 110, 90].map(mk);
    const [s] = priceStats(pts);
    expect(s).toMatchObject({ count: 5, min: 80, median: 100, max: 120, offers: 5 });
    expect(marketHint(110, s)).toEqual({ near: true, median: 100, count: 5 });
    expect(marketHint(200, s)).toBeNull();
    expect(marketHint(100, { median: 100, count: 4 })).toBeNull();
    expect(filterPoints(pts, 'كارت')).toHaveLength(5);
    expect(filterPoints(pts, 'باب')).toHaveLength(0);
  });
  it('writes CSV safely', () => {
    expect(toCsv(['a', 'b'], [['=1+1', 'x,"y"'], [-5, null]])).toBe('﻿a,b\r\n\'=1+1,"x,""y"""\r\n-5,\r\n');
    // Security audit 2026-12-07: every string is guarded, even after a sign and a digit.
    expect(toCsv(['a'], [['-1+cmd|calc'], ['+201012345678'], ['@SUM(1)'], [-2.5]])).toBe("\uFEFFa\r\n'-1+cmd|calc\r\n'+201012345678\r\n'@SUM(1)\r\n-2.5\r\n");
  });
});
