import { conversionStats, designReminderDue, releaseDue } from './cabin-commerce';

const day = 86_400_000;
const now = new Date('2026-12-10T12:00:00Z');

describe('cabin escrow auto-release', () => {
  const base = { status: 'DELIVERED', depositStatus: 'CONFIRMED', customerConfirmedAt: new Date(now.getTime() - 3 * day), disputeOpenedAt: null };

  it('releases once the dispute window passed after the customer confirmed', () => {
    expect(releaseDue(base, 3, now)).toBe(true);
    expect(releaseDue({ ...base, customerConfirmedAt: new Date(now.getTime() - 2 * day) }, 3, now)).toBe(false);
  });

  it('never without the customer confirmation, with a dispute, or before delivery', () => {
    expect(releaseDue({ ...base, customerConfirmedAt: null }, 3, now)).toBe(false);
    expect(releaseDue({ ...base, disputeOpenedAt: now }, 3, now)).toBe(false);
    expect(releaseDue({ ...base, status: 'SHIPPED' }, 3, now)).toBe(false);
    expect(releaseDue({ ...base, depositStatus: 'SETTLED' }, 3, now)).toBe(false);
  });

  it('a 0-day window releases immediately; a bad value uses 3 days', () => {
    expect(releaseDue({ ...base, customerConfirmedAt: now }, 0, now)).toBe(true);
    expect(releaseDue({ ...base, customerConfirmedAt: new Date(now.getTime() - day) }, NaN, now)).toBe(false);
  });
});

describe('abandoned design reminder', () => {
  const d = { status: 'DRAFT', updatedAt: new Date(now.getTime() - 49 * 3_600_000), reminderSentAt: null, hasOrder: false };
  it('one reminder for a draft without an order after the hours', () => {
    expect(designReminderDue(d, 48, now)).toBe(true);
    expect(designReminderDue({ ...d, updatedAt: new Date(now.getTime() - 47 * 3_600_000) }, 48, now)).toBe(false);
  });
  it('never twice, never for ordered/submitted designs, off at 0', () => {
    expect(designReminderDue({ ...d, reminderSentAt: now }, 48, now)).toBe(false);
    expect(designReminderDue({ ...d, hasOrder: true }, 48, now)).toBe(false);
    expect(designReminderDue({ ...d, status: 'SUBMITTED' }, 48, now)).toBe(false);
    expect(designReminderDue(d, 0, now)).toBe(false);
  });
});

describe('designs → orders conversion', () => {
  it('counts the funnel', () => {
    const s = conversionStats([
      { status: 'DRAFT', reminderSentAt: now, cabinOrder: null },
      { status: 'DRAFT', reminderSentAt: null, cabinOrder: null },
      { status: 'SUBMITTED', reminderSentAt: now, cabinOrder: { status: 'DELIVERED', depositStatus: 'SETTLED', total: 50000 } },
      { status: 'SUBMITTED', reminderSentAt: null, cabinOrder: { status: 'PENDING', depositStatus: 'PENDING', total: 30000 } },
      { status: 'SUBMITTED', reminderSentAt: null, cabinOrder: { status: 'CANCELLED', depositStatus: 'REFUNDED', total: 10000 } },
    ]);
    expect(s).toMatchObject({
      designs: 5, ordered: 3, funded: 1, delivered: 1, cancelled: 1, abandoned: 2,
      reminded: 2, remindedThenOrdered: 1, conversionPct: 60, fundedPct: 20, reminderConversionPct: 50, orderValue: 80000,
    });
  });
  it('empty → zeros, no division by zero', () => {
    expect(conversionStats([])).toMatchObject({ designs: 0, conversionPct: 0, reminderConversionPct: 0 });
  });
});
