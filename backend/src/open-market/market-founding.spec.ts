import { addMonths, daysLeft, expiryNoticeWindow, foundingGrant, needsExpiryNotice, planPriority, shouldReleaseNow } from './market-founding';

const now = new Date('2026-12-09T10:00:00Z');
const S = { priorityEnabled: true, priorityWindowMinutes: 10, priorityMinFounding: 3 };
const f = (id: string) => ({ id, isFounding: true });
const n = (id: string) => ({ id, isFounding: false });

describe('planPriority', () => {
  it('holds the others back for the window when enough founding traders match', () => {
    const p = planPriority([f('a'), f('b'), f('c'), n('x'), n('y')], S, now);
    expect(p.immediate).toEqual(['a', 'b', 'c']);
    expect(p.held).toEqual(['x', 'y']);
    expect(p.releaseAt).toEqual(new Date('2026-12-09T10:10:00Z'));
  });
  it('sends to everyone at once with fewer founding matches than the minimum', () => {
    const p = planPriority([f('a'), f('b'), n('x')], S, now);
    expect(p.immediate.sort()).toEqual(['a', 'b', 'x']);
    expect(p.held).toEqual([]);
    expect(p.releaseAt).toBeNull();
  });
  it('sends to everyone at once when no founding trader matches', () => {
    expect(planPriority([n('x'), n('y')], S, now).immediate).toEqual(['x', 'y']);
  });
  it('sends to everyone at once when the switch is off or the window is closed', () => {
    const all = [f('a'), f('b'), f('c'), n('x')];
    expect(planPriority(all, { ...S, priorityEnabled: false }, now).held).toEqual([]);
    expect(planPriority(all, { ...S, priorityWindowMinutes: 0 }, now).held).toEqual([]);
  });
  it('has nothing to hold when only founding traders match', () => {
    const p = planPriority([f('a'), f('b'), f('c')], S, now);
    expect(p.held).toEqual([]);
    expect(p.releaseAt).toBeNull();
  });
  it('honours a minimum of 1', () => {
    const p = planPriority([f('a'), n('x')], { ...S, priorityMinFounding: 1 }, now);
    expect(p.immediate).toEqual(['a']);
    expect(p.held).toEqual(['x']);
  });
});

describe('shouldReleaseNow', () => {
  const at = (m: number) => new Date(now.getTime() + m * 60_000);
  it('releases when the window is over', () => {
    expect(shouldReleaseNow({ releaseAt: at(-1), now, foundingDispatches: [{ declinedAt: null }] })).toBe(true);
    expect(shouldReleaseNow({ releaseAt: now, now, foundingDispatches: [] })).toBe(true);
  });
  it('waits while a founding trader may still answer', () => {
    expect(shouldReleaseNow({ releaseAt: at(5), now, foundingDispatches: [{ declinedAt: now }, { declinedAt: null }] })).toBe(false);
  });
  it('releases early when every founding trader declined', () => {
    expect(shouldReleaseNow({ releaseAt: at(5), now, foundingDispatches: [{ declinedAt: now }, { declinedAt: now }] })).toBe(true);
  });
  it('does not release early with no founding rows to judge by', () => {
    expect(shouldReleaseNow({ releaseAt: at(5), now, foundingDispatches: [] })).toBe(false);
  });
});

describe('foundingGrant', () => {
  it('grants N months from now', () => {
    expect(foundingGrant(null, now, 12)).toEqual({ subscribedUntil: new Date('2027-12-09T10:00:00Z') });
    expect(foundingGrant({ tier: 'FREE', subscribedUntil: null }, now, 12)?.subscribedUntil).toEqual(new Date('2027-12-09T10:00:00Z'));
  });
  it('never shortens a longer period and never touches EXEMPT', () => {
    expect(foundingGrant({ tier: 'SUBSCRIBED', subscribedUntil: new Date('2028-06-01T00:00:00Z') }, now, 12)).toBeNull();
    expect(foundingGrant({ tier: 'EXEMPT', subscribedUntil: null }, now, 12)).toBeNull();
  });
  it('extends a shorter period', () => {
    expect(foundingGrant({ tier: 'SUBSCRIBED', subscribedUntil: new Date('2026-12-20T00:00:00Z') }, now, 12)).not.toBeNull();
  });
  it('clamps month ends', () => {
    expect(addMonths(new Date('2026-01-31T00:00:00Z'), 1)).toEqual(new Date('2026-02-28T00:00:00Z'));
  });
});

describe('plan expiry notice', () => {
  const days = 30;
  const soon = new Date(now.getTime() + 10 * 86_400_000);
  it('notifies a plan that ends within the lead time, once', () => {
    expect(needsExpiryNotice({ tier: 'SUBSCRIBED', subscribedUntil: soon }, now, days)).toBe(true);
    expect(needsExpiryNotice({ tier: 'SUBSCRIBED', subscribedUntil: soon, expiryNoticeFor: soon }, now, days)).toBe(false);
  });
  it('ignores far, past, EXEMPT and open plans', () => {
    expect(needsExpiryNotice({ tier: 'SUBSCRIBED', subscribedUntil: new Date(now.getTime() + 90 * 86_400_000) }, now, days)).toBe(false);
    expect(needsExpiryNotice({ tier: 'SUBSCRIBED', subscribedUntil: new Date(now.getTime() - 1000) }, now, days)).toBe(false);
    expect(needsExpiryNotice({ tier: 'EXEMPT', subscribedUntil: soon }, now, days)).toBe(false);
    expect(needsExpiryNotice({ tier: 'FREE', subscribedUntil: null }, now, days)).toBe(false);
  });
  it('window and days left', () => {
    expect(expiryNoticeWindow(now, 30).to).toEqual(new Date('2027-01-08T10:00:00Z'));
    expect(daysLeft(soon, now)).toBe(10);
    expect(daysLeft(new Date(now.getTime() + 1000), now)).toBe(1);
  });
});
