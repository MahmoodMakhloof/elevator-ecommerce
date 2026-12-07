import { awaitingTransfer, hoursLeft, paymentDueAt, reminderDue } from './payment-deadline';

const H = 3_600_000;

describe('payment deadline', () => {
  const placed = new Date('2026-12-01T10:00:00Z');
  const waiting = { status: 'PENDING', depositStatus: 'PENDING', createdAt: placed };

  it('is placement + hold hours while the transfer is awaited', () => {
    expect(paymentDueAt(waiting, 72)).toEqual(new Date(placed.getTime() + 72 * H));
    expect(awaitingTransfer(waiting)).toBe(true);
  });

  it('has no deadline once a receipt is uploaded, the hold is settled, or the window is off', () => {
    expect(paymentDueAt({ ...waiting, depositStatus: 'RECEIPT_SUBMITTED' }, 72)).toBeNull();
    expect(paymentDueAt({ ...waiting, depositStatus: 'CONFIRMED' }, 72)).toBeNull();
    expect(paymentDueAt({ ...waiting, depositStatus: 'NOT_REQUIRED' }, 72)).toBeNull();
    expect(paymentDueAt({ ...waiting, status: 'CANCELLED' }, 72)).toBeNull();
    expect(paymentDueAt(waiting, 0)).toBeNull();
    expect(paymentDueAt(waiting, null)).toBeNull();
  });

  it('reminds 24 h before, then 3 h before, never twice and never after the deadline', () => {
    const due = new Date(placed.getTime() + 72 * H);
    const none = { reminded24At: null, reminded3At: null };
    expect(reminderDue(due, none, new Date(due.getTime() - 30 * H))).toBeNull();
    expect(reminderDue(due, none, new Date(due.getTime() - 23 * H))).toBe(24);
    const after24 = { reminded24At: new Date(due.getTime() - 23 * H), reminded3At: null };
    expect(reminderDue(due, after24, new Date(due.getTime() - 10 * H))).toBeNull();
    expect(reminderDue(due, after24, new Date(due.getTime() - 2 * H))).toBe(3);
    expect(reminderDue(due, { ...after24, reminded3At: new Date() }, new Date(due.getTime() - H))).toBeNull();
    expect(reminderDue(due, none, new Date(due.getTime() + H))).toBeNull();
    expect(reminderDue(null, none, new Date())).toBeNull();
  });

  it('a late sweep (or a short window) sends only the 3 h reminder', () => {
    const due = new Date(placed.getTime() + 72 * H);
    expect(reminderDue(due, { reminded24At: null, reminded3At: null }, new Date(due.getTime() - 2 * H))).toBe(3);
  });

  it('rounds the hours left up, at least one', () => {
    const due = new Date(placed.getTime() + 72 * H);
    expect(hoursLeft(due, new Date(due.getTime() - 2.2 * H))).toBe(3);
    expect(hoursLeft(due, new Date(due.getTime() - 60_000))).toBe(1);
  });
});
