import {
  DispatchFact,
  median,
  monthWindow,
  monthlySummaryDue,
  rankAmong,
  summarizeTraderMonth,
  worthSending,
  zoneOffsetMinutes,
} from './trader-report';

const at = (iso: string) => new Date(iso);

function fact(over: Partial<DispatchFact> & { requestId: string }): DispatchFact {
  return {
    reference: `PR-${over.requestId.toUpperCase()}`,
    title: `t-${over.requestId}`,
    dispatchedAt: at('2026-11-10T10:00:00Z'),
    seenAt: null,
    declinedAt: null,
    offerAt: null,
    revealed: false,
    requestStatus: 'EXPIRED',
    requestExpiresAt: at('2026-11-13T10:00:00Z'),
    ...over,
  };
}

describe('monthWindow (country time zone)', () => {
  it('Cairo: month starts at local midnight (UTC+2 in winter)', () => {
    const w = monthWindow('Africa/Cairo', at('2026-12-09T09:00:00Z'), 0);
    expect(w.key).toBe('2026-12');
    expect(w.start.toISOString()).toBe('2026-11-30T22:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-12-31T22:00:00.000Z');
  });

  it('previous month across a year boundary', () => {
    const w = monthWindow('Asia/Riyadh', at('2027-01-02T00:30:00Z'), -1);
    expect(w.key).toBe('2026-12');
    expect(w.start.toISOString()).toBe('2026-11-30T21:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-12-31T21:00:00.000Z');
  });

  it('an instant still in the old month in UTC is already the new month locally', () => {
    // 22:30 UTC on Nov 30 = 00:30 Dec 1 in Cairo.
    expect(monthWindow('Africa/Cairo', at('2026-11-30T22:30:00Z'), 0).key).toBe('2026-12');
    expect(monthWindow('UTC', at('2026-11-30T22:30:00Z'), 0).key).toBe('2026-11');
  });

  it('a summer month in Cairo (DST, UTC+3) starts 3 h before UTC midnight', () => {
    expect(zoneOffsetMinutes('Africa/Cairo', at('2026-07-15T12:00:00Z'))).toBe(180);
    const w = monthWindow('Africa/Cairo', at('2026-07-15T12:00:00Z'), 0);
    expect(w.start.toISOString()).toBe('2026-06-30T21:00:00.000Z');
  });

  it('unknown zone falls back to UTC', () => {
    const w = monthWindow('Not/AZone', at('2026-12-09T09:00:00Z'), 0);
    expect(w.start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
});

describe('summarizeTraderMonth', () => {
  const now = at('2026-12-02T08:00:00Z');

  it('counts received, seen, replied, declined, chosen and the median reply time', () => {
    const facts = [
      // replied after 10 min, chosen
      fact({ requestId: 'a', seenAt: at('2026-11-10T10:05:00Z'), offerAt: at('2026-11-10T10:10:00Z'), revealed: true }),
      // replied via WhatsApp link without seenAt → still seen; 30 min
      fact({ requestId: 'b', offerAt: at('2026-11-10T10:30:00Z') }),
      // replied after 20 min, not chosen
      fact({ requestId: 'c', seenAt: at('2026-11-10T10:01:00Z'), offerAt: at('2026-11-10T10:20:00Z') }),
      // seen then declined: not a reply, not missed
      fact({ requestId: 'd', seenAt: at('2026-11-10T11:00:00Z'), declinedAt: at('2026-11-10T11:01:00Z') }),
      // never opened, request expired → missed
      fact({ requestId: 'e', dispatchedAt: at('2026-11-20T10:00:00Z') }),
      // seen, no answer, request closed by the customer → missed
      fact({ requestId: 'f', seenAt: at('2026-11-12T10:00:00Z'), requestStatus: 'CLOSED' }),
      // still open and not expired → not missed yet
      fact({ requestId: 'g', requestStatus: 'OPEN', requestExpiresAt: at('2026-12-05T00:00:00Z') }),
      // OPEN but past expiresAt (expiry job not run yet) → missed, shown as EXPIRED
      fact({ requestId: 'h', dispatchedAt: at('2026-11-28T10:00:00Z'), requestStatus: 'OPEN', requestExpiresAt: at('2026-12-01T10:00:00Z') }),
      // hidden by moderation → never missed
      fact({ requestId: 'i', requestHidden: true }),
    ];
    const s = summarizeTraderMonth(facts, now, 20);
    expect(s.received).toBe(9);
    expect(s.seen).toBe(5);
    expect(s.replied).toBe(3);
    expect(s.declined).toBe(1);
    expect(s.chosen).toBe(1);
    expect(s.responseMinutes).toBe(20);
    expect(s.replyRate).toBe(33.3);
    expect(s.missedCount).toBe(3);
    expect(s.missed.map((m) => m.requestId)).toEqual(['h', 'e', 'f']);
    expect(s.missed[0].status).toBe('EXPIRED');
    expect(s.missed[2].status).toBe('CLOSED');
  });

  it('median of an even count averages the two middle values, rounded to minutes', () => {
    const s = summarizeTraderMonth(
      [
        fact({ requestId: 'a', offerAt: at('2026-11-10T10:05:00Z') }),
        fact({ requestId: 'b', offerAt: at('2026-11-10T10:12:00Z') }),
      ],
      now,
      20,
    );
    expect(s.responseMinutes).toBe(9); // (5 + 12) / 2 = 8.5 → 9
  });

  it('nothing received: zeros and nulls', () => {
    const s = summarizeTraderMonth([], now, 20);
    expect(s).toMatchObject({ received: 0, seen: 0, replied: 0, chosen: 0, responseMinutes: null, replyRate: null, missedCount: 0, missed: [] });
  });

  it('caps the missed list but counts all of them', () => {
    const facts = Array.from({ length: 5 }, (_, i) => fact({ requestId: `m${i}`, dispatchedAt: at(`2026-11-0${i + 1}T10:00:00Z`) }));
    const s = summarizeTraderMonth(facts, now, 2);
    expect(s.missedCount).toBe(5);
    expect(s.missed.map((m) => m.requestId)).toEqual(['m4', 'm3']);
    expect(summarizeTraderMonth(facts, now, 0).missed).toEqual([]);
  });

  it('an offer stamped before the dispatch row (clock skew) counts as 0 minutes', () => {
    const s = summarizeTraderMonth([fact({ requestId: 'a', offerAt: at('2026-11-10T09:59:00Z') })], now, 20);
    expect(s.responseMinutes).toBe(0);
  });
});

describe('median', () => {
  it('odd, even, empty', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('rankAmong', () => {
  const me = { traderId: 'me', received: 10, replied: 5 };

  it('1 + peers strictly better; ties share a rank; the trader is counted', () => {
    const peers = [
      { traderId: 'a', received: 10, replied: 8 },
      { traderId: 'b', received: 20, replied: 5 }, // same replies, lower rate → below me
      { traderId: 'c', received: 5, replied: 5 }, // same replies, higher rate → above me
      { traderId: 'd', received: 10, replied: 5 }, // exact tie
      { traderId: 'me', received: 10, replied: 5 },
    ];
    expect(rankAmong(peers, me)).toEqual({ rank: 3, of: 5 });
  });

  it('a trader with no request in the period still ranks (last)', () => {
    expect(rankAmong([{ traderId: 'a', received: 1, replied: 1 }], { traderId: 'me', received: 0, replied: 0 })).toEqual({ rank: 2, of: 2 });
  });

  it('no peers → null', () => {
    expect(rankAmong([me], me)).toBeNull();
    expect(rankAmong([], me)).toBeNull();
  });
});

describe('monthlySummaryDue / worthSending', () => {
  const s = { enabled: true, day: 1, hour: 10 };

  it('from the local day and hour on, per zone', () => {
    // 07:59 UTC = 09:59 Cairo on Dec 1: not yet.
    expect(monthlySummaryDue('Africa/Cairo', at('2026-12-01T07:59:00Z'), s)).toBe(false);
    expect(monthlySummaryDue('Africa/Cairo', at('2026-12-01T08:00:00Z'), s)).toBe(true);
    // later in the month it is still due (the per-trader marker keeps it to once)
    expect(monthlySummaryDue('Africa/Cairo', at('2026-12-20T03:00:00Z'), s)).toBe(true);
    // Riyadh is an hour ahead of Cairo in winter
    expect(monthlySummaryDue('Asia/Riyadh', at('2026-12-01T07:00:00Z'), s)).toBe(true);
  });

  it('a later send day waits; off when disabled', () => {
    expect(monthlySummaryDue('UTC', at('2026-12-02T12:00:00Z'), { ...s, day: 3 })).toBe(false);
    expect(monthlySummaryDue('UTC', at('2026-12-03T10:00:00Z'), { ...s, day: 3 })).toBe(true);
    expect(monthlySummaryDue('UTC', at('2026-12-10T10:00:00Z'), { ...s, enabled: false })).toBe(false);
  });

  it('minimum activity (at least 1)', () => {
    expect(worthSending({ received: 0 }, 0)).toBe(false);
    expect(worthSending({ received: 1 }, 1)).toBe(true);
    expect(worthSending({ received: 4 }, 5)).toBe(false);
  });
});
