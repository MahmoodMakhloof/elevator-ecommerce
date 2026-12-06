import { checkArgs } from './tool-schema';
import { PENDING_ACTION_KIND, pendingChatId, pendingState, readPayload } from './pending-actions';
import { parseCartField } from './chat-request';
import { ACCOUNT_TOOLS } from './account-tools';
import { boundCards, links, MAX_CARDS_PER_REPLY } from './chat-cards';
import { agentLocale, copyFor, money, orderStatusLabel } from './agent-copy';

describe('checkArgs', () => {
  const schema = {
    type: 'object' as const,
    properties: {
      order: { type: 'string' as const, maxLength: 8 },
      qty: { type: 'integer' as const, minimum: 1, maximum: 5 },
      pay: { type: 'string' as const, enum: ['FULL', 'DEPOSIT'] },
      lines: { type: 'array' as const, maxItems: 2, items: { type: 'object' as const, properties: { id: { type: 'string' as const } }, required: ['id'] } },
    },
    required: ['order'],
  };

  it('cleans, coerces and drops unknown keys', () => {
    const r = checkArgs(schema, { order: ' MO-1 ', qty: '2', userId: 'someone-else', pay: 'FULL' });
    expect(r).toEqual({ ok: true, value: { order: 'MO-1', qty: 2, pay: 'FULL' } });
  });

  it('refuses missing, wrong-type, out-of-range and non-enum values', () => {
    expect(checkArgs(schema, {}).ok).toBe(false);
    expect(checkArgs(schema, { order: { $ne: 1 } }).ok).toBe(false);
    expect(checkArgs(schema, { order: 'x', qty: 9 }).ok).toBe(false);
    expect(checkArgs(schema, { order: 'x', qty: 1.5 }).ok).toBe(false);
    expect(checkArgs(schema, { order: 'x', pay: 'COD' }).ok).toBe(false);
    expect(checkArgs(schema, { order: 'too-long-ref' }).ok).toBe(false);
    expect(checkArgs(schema, { order: 'x', lines: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }).ok).toBe(false);
    expect(checkArgs(schema, { order: 'x', lines: [{}] }).ok).toBe(false);
    expect(checkArgs(schema, 'not an object').ok).toBe(false);
  });

  it('every registered tool schema accepts an empty optional set or names its required keys', () => {
    for (const t of ACCOUNT_TOOLS) {
      const r = checkArgs(t.parameters, {});
      expect(r.ok).toBe(!(t.parameters.required ?? []).length);
    }
  });
});

describe('pendingState', () => {
  const now = new Date('2026-12-06T10:00:00Z');
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'a1',
    chatId: pendingChatId('u1'),
    userId: 'u1',
    kind: PENDING_ACTION_KIND,
    payload: { type: 'cancel_order', args: {}, locale: 'ar' },
    expiresAt: new Date(now.getTime() + 60_000),
    postedAt: null,
    postedId: null,
    ...over,
  });

  it('OK for the owner before expiry', () => expect(pendingState(row() as any, 'u1', now)).toBe('OK'));
  it('NOT_FOUND for another user, a WhatsApp draft or nothing', () => {
    expect(pendingState(row() as any, 'u2', now)).toBe('NOT_FOUND');
    expect(pendingState(row({ kind: 'MARKET', chatId: '2010000000@c.us' }) as any, 'u1', now)).toBe('NOT_FOUND');
    expect(pendingState(row({ chatId: pendingChatId('u2') }) as any, 'u1', now)).toBe('NOT_FOUND');
    expect(pendingState(null, 'u1', now)).toBe('NOT_FOUND');
  });
  it('EXPIRED at/after expiry; DONE / CANCELLED once claimed', () => {
    expect(pendingState(row({ expiresAt: now }) as any, 'u1', now)).toBe('EXPIRED');
    expect(pendingState(row({ postedAt: now, postedId: 'o1' }) as any, 'u1', now)).toBe('DONE');
    expect(pendingState(row({ postedAt: now, postedId: 'CANCELLED' }) as any, 'u1', now)).toBe('CANCELLED');
  });
  it('readPayload rejects garbage', () => {
    expect(readPayload(null)).toBeNull();
    expect(readPayload({ type: 1 })).toBeNull();
    expect(readPayload({ type: 'x', args: {}, locale: 'fr' })).toEqual({ type: 'x', args: {}, locale: 'ar' });
  });
});

describe('parseCartField', () => {
  it('absent → [], valid → lines, malformed → null', () => {
    expect(parseCartField(undefined)).toEqual([]);
    expect(parseCartField('')).toEqual([]);
    expect(parseCartField('[{"itemId":"i1","quantity":2}]')).toEqual([{ itemId: 'i1', quantity: 2 }]);
    expect(parseCartField('{nope')).toBeNull();
    expect(parseCartField('[{"itemId":"i1","quantity":0}]')).toBeNull();
    expect(parseCartField('[{"itemId":"i1","quantity":"2"}]')).toBeNull();
    expect(parseCartField(JSON.stringify(Array.from({ length: 51 }, () => ({ itemId: 'i', quantity: 1 }))))).toBeNull();
  });
});

describe('cards and copy', () => {
  it('links point at real screens on each surface', () => {
    expect(links.order('o1')).toEqual({ web: '/orders/o1', app: '/shop/orders/o1' });
    expect(links.request('r1')).toEqual({ web: '/market/requests/r1', app: '/request/r1' });
    expect(links.traderRequest('r1')).toEqual({ portal: '/dashboard/market/r1', app: '/trader/request/r1' });
  });
  it('bounds the number of cards and rows', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ kind: 'link' as const, title: `t${i}` }));
    expect(boundCards(many)).toHaveLength(MAX_CARDS_PER_REPLY);
    const list = { kind: 'list' as const, title: 'x', rows: Array.from({ length: 30 }, (_, i) => ({ id: String(i), title: 'r' })) };
    expect((boundCards([list])[0] as any).rows).toHaveLength(10);
  });
  it('MSA Arabic by default, English on request, Latin digits', () => {
    expect(agentLocale(undefined)).toBe('ar');
    expect(agentLocale('en-US')).toBe('en');
    expect(orderStatusLabel('ar', 'SHIPPED')).toBe('تم الشحن');
    expect(orderStatusLabel('en', 'SHIPPED')).toBe('Shipped');
    expect(copyFor('ar').confirm).toBe('تأكيد');
    expect(money(12500, 'EGP')).toBe('12,500 EGP');
  });
});
