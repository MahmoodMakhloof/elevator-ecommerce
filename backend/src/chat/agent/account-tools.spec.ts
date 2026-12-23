import { AccountToolsService, toolError } from './account-tools.service';
import { OrdersService } from '../../orders/orders.service';
import { OpenMarketService } from '../../open-market/open-market.service';
import { CabinOrdersService } from '../../cabin/cabin-orders.service';
import { ACCOUNT_TOOLS, declarationsForMember, declarationsForRole, toolsForMember, toolsForRole } from './account-tools';
import { PENDING_ACTION_TTL_MS, pendingChatId } from './pending-actions';
import { auditLine } from './tool-audit';

/**
 * Permission checks of the assistant's account tools and the pending-action
 * confirm flow. Prisma is an in-memory fake that honours the `where` clauses
 * the service sends, so ownership is enforced the way the database would.
 */
const A = { id: 'user-a', role: 'CUSTOMER' };
const B = { id: 'user-b', role: 'CUSTOMER' };

function fakeDb() {
  const orders = [
    { id: 'o-a', orderNumber: 'MO-A1', userId: 'user-a', status: 'PENDING' },
    { id: 'o-a2', orderNumber: 'MO-A2', userId: 'user-a', status: 'SHIPPED' },
    { id: 'o-b', orderNumber: 'MO-B1', userId: 'user-b', status: 'PENDING' },
  ];
  const drafts: any[] = [];
  let seq = 0;
  const matches = (row: any, where: any): boolean =>
    Object.entries(where ?? {}).every(([k, v]: [string, any]) => {
      if (k === 'OR') return (v as any[]).some((w) => matches(row, w));
      if (v && typeof v === 'object' && !(v instanceof Date) && 'gt' in v) return row[k] > v.gt;
      if (v instanceof Date) return row[k]?.getTime() === v.getTime();
      return row[k] === v;
    });
  return {
    orders,
    drafts,
    order: { findFirst: jest.fn(async ({ where }: any) => orders.find((o) => matches(o, where)) ?? null) },
    // Customer lookups carry userId (none of A's); the trader-side lookup does not.
    partRequest: { findFirst: jest.fn(async ({ where }: any) => (where.userId ? null : { id: 'r1', reference: 'PR-1' })) },
    traderProfile: { findUnique: jest.fn(async ({ where }: any) => (where.userId === 'factory-owner' ? { id: 'tp-f', isCabinManufacturer: true } : null)) },
    serviceJob: { findFirst: jest.fn(async () => null) },
    item: { findMany: jest.fn(async ({ where }: any) => where.id.in.map((id: string) => ({ id, name: `Item ${id}`, nameAr: `قطعة ${id}` }))) },
    address: {
      findFirst: jest.fn(async ({ where }: any) => (where.userId === 'user-a' ? { id: 'addr-a', userId: 'user-a', label: 'البيت', street: '12 ش التحرير', city: 'القاهرة', governorate: 'القاهرة', zipCode: null, phone: '01012345678' } : null)),
      findMany: jest.fn(async () => []),
    },
    user: { findUnique: jest.fn(async () => ({ name: 'أحمد', phone: '01012345678', countryCode: 'EG' })) },
    chatMarketDraft: {
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `act-${++seq}`, postedAt: null, postedId: null, createdAt: new Date(), ...data };
        drafts.push(row);
        return { id: row.id };
      }),
      findUnique: jest.fn(async ({ where }: any) => drafts.find((d) => d.id === where.id) ?? null),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hit = drafts.filter((d) => matches(d, where));
        hit.forEach((d) => Object.assign(d, data));
        return { count: hit.length };
      }),
      update: jest.fn(async ({ where, data }: any) => Object.assign(drafts.find((d) => d.id === where.id), data)),
    },
  };
}

function setup() {
  const db = fakeDb();
  const orders = {
    findAll: jest.fn(async (userId: string) => db.orders.filter((o) => o.userId === userId)),
    findOne: jest.fn(async (id: string, userId: string) => {
      const o = db.orders.find((x) => x.id === id && x.userId === userId);
      if (!o) throw Object.assign(new Error('Order not found'), { status: 404 });
      return { ...o, total: 100, currency: 'EGP', orderItems: [] };
    }),
    cancelOwnOrder: jest.fn(async (id: string, userId: string) => {
      const o = db.orders.find((x) => x.id === id);
      if (!o || o.userId !== userId) throw Object.assign(new Error('Order not found'), { status: 404 });
      o.status = 'CANCELLED';
      return o;
    }),
    create: jest.fn(async () => ({ id: 'o-new', orderNumber: 'MO-NEW', status: 'PENDING', total: 300, currency: 'EGP', orderItems: [] })),
  };
  const market = {
    traderIdFor: jest.fn(async (userId: string) => {
      if (userId === 'trader-owner') return 'tp-1';
      throw Object.assign(new Error('Trader profile not found'), { status: 404 });
    }),
    traderGetRequest: jest.fn(async () => ({ title: 'كالون', lines: [{ no: 1, name: 'كالون', quantity: 1 }], country: { currency: 'EGP' }, myOffer: null })),
    traderInbox: jest.fn(async () => ({ items: [], total: 0 })),
    submitOffer: jest.fn(async () => ({ ok: true })),
  };
  const cabin = { listManufacturerOrders: jest.fn(async () => [{ id: 'co1', orderNumber: 'CAB-1', status: 'CONFIRMED', createdAt: new Date() }]) };
  const services = new Map<any, any>([[OrdersService, orders], [OpenMarketService, market], [CabinOrdersService, cabin]]);
  const moduleRef = { get: jest.fn((cls: any) => services.get(cls)) };
  const pricing = { getItemPrice: jest.fn(async () => ({ finalPrice: 150, stockAvailability: { totalStock: 99 } })) };
  const svc = new AccountToolsService(db as any, pricing as any, moduleRef as any);
  return { db, orders, svc, pricing, market, cabin };
}

const ctx = { locale: 'ar' as const, cart: [] as { itemId: string; quantity: number }[] };

describe('account tools — registry', () => {
  it('every confirm tool is declared with roles; ADMIN/FINANCE/guests get none', () => {
    for (const t of ACCOUNT_TOOLS) expect(t.roles.length).toBeGreaterThan(0);
    expect(toolsForRole('ADMIN')).toEqual([]);
    expect(toolsForRole('FINANCE')).toEqual([]);
    expect(toolsForRole(undefined)).toEqual([]);
  });

  it('money and irreversible actions are confirm-required', () => {
    for (const name of ['place_order', 'cancel_order', 'send_offer', 'reveal_trader_contact', 'cancel_job', 'close_part_request', 'create_part_request', 'request_technician', 'open_support_ticket']) {
      expect(ACCOUNT_TOOLS.find((t) => t.name === name)?.risk).toBe('confirm');
    }
  });

  it('customers do not get the business tools; traders do not get the store-order tools', () => {
    const customer = declarationsForRole('CUSTOMER').map((d) => d.name);
    const trader = declarationsForRole('TRADER').map((d) => d.name);
    expect(customer).toContain('place_order');
    expect(customer.includes('send_offer')).toBe(false);
    expect(trader).toContain('send_offer');
    expect(trader.includes('get_my_orders')).toBe(false);
    expect(trader.includes('place_order')).toBe(false);
  });
});

describe('account tools — ownership', () => {
  it("user A cannot prepare cancelling user B's order (by id or by number): NOT_FOUND, nothing stored", async () => {
    const { svc, db, orders } = setup();
    const s = svc.forUser(A, ctx);
    expect(await s.execute('cancel_order', { order: 'o-b' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await s.execute('cancel_order', { order: 'MO-B1' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(db.drafts).toHaveLength(0);
    expect(orders.cancelOwnOrder).not.toHaveBeenCalled();
  });

  it("user A cannot read user B's order", async () => {
    const { svc } = setup();
    expect(await svc.forUser(A, ctx).execute('get_order', { order: 'MO-B1' })).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('get_my_orders reads only the signed-in user (the model cannot pass a user id)', async () => {
    const { svc, orders } = setup();
    const out: any = await svc.forUser(A, ctx).execute('get_my_orders', { userId: 'user-b' });
    expect(orders.findAll).toHaveBeenCalledWith('user-a', 'CUSTOMER');
    expect(out.orders.map((o: any) => o.id)).toEqual(['o-a', 'o-a2']);
  });

  it('a role without the tool is refused, whatever the model asks', async () => {
    const { svc, orders } = setup();
    expect(await svc.forUser({ id: 'adm', role: 'ADMIN' }, ctx).execute('get_my_orders', {})).toMatchObject({ ok: false, code: 'NOT_ALLOWED' });
    expect(await svc.forUser({ id: 't', role: 'TRADER' }, ctx).execute('cancel_order', { order: 'o-a' })).toMatchObject({ ok: false, code: 'NOT_ALLOWED' });
    expect(svc.forUser({ id: 'adm', role: 'ADMIN' }, ctx).declarations).toEqual([]);
    expect(orders.findAll).not.toHaveBeenCalled();
  });

  it('invalid arguments never reach a service', async () => {
    const { svc, orders } = setup();
    const out: any = await svc.forUser(A, ctx).execute('get_order', { order: { $ne: null } });
    expect(out.code).toBe('INVALID_ARGS');
    expect(orders.findOne).not.toHaveBeenCalled();
  });

  it('an order already shipped is not offered for cancelling', async () => {
    const { svc, db } = setup();
    const out: any = await svc.forUser(A, ctx).execute('cancel_order', { order: 'MO-A2' });
    expect(out.code).toBe('NOT_CANCELLABLE');
    expect(db.drafts).toHaveLength(0);
  });
});

describe('account tools — pending action confirm flow', () => {
  async function prepared() {
    const env = setup();
    const s = env.svc.forUser(A, ctx);
    const data: any = await s.execute('cancel_order', { order: 'MO-A1' });
    const cards = s.drainCards();
    return { ...env, data, cards, actionId: (cards[0] as any).actionId as string };
  }

  it('prepares without executing; the model never sees the action id', async () => {
    const { data, cards, orders, db } = await prepared();
    expect(data.pendingConfirmation).toBe(true);
    expect(JSON.stringify(data)).not.toContain('act-');
    expect(cards[0]).toMatchObject({ kind: 'confirm', action: 'cancel_order', confirmLabel: 'تأكيد', cancelLabel: 'إلغاء' });
    expect(orders.cancelOwnOrder).not.toHaveBeenCalled();
    expect(db.drafts[0]).toMatchObject({ chatId: pendingChatId('user-a'), userId: 'user-a', kind: 'ACTION' });
  });

  it('another user confirming gets 404 and nothing runs', async () => {
    const { svc, actionId, orders } = await prepared();
    await expect(svc.confirmAction(B, actionId)).rejects.toThrow();
    let status = 0;
    await svc.confirmAction(B, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(404);
    expect(orders.cancelOwnOrder).not.toHaveBeenCalled();
  });

  it('the owner confirms once; a second confirm is 409 and does not run again', async () => {
    const { svc, actionId, orders } = await prepared();
    const res = await svc.confirmAction(A, actionId);
    expect(res.status).toBe('DONE');
    expect(orders.cancelOwnOrder).toHaveBeenCalledWith('o-a', 'user-a');
    let status = 0;
    await svc.confirmAction(A, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(409);
    expect(orders.cancelOwnOrder).toHaveBeenCalledTimes(1);
  });

  it('two taps at once: exactly one executes (single conditional claim)', async () => {
    const { svc, actionId, orders } = await prepared();
    const results = await Promise.allSettled([svc.confirmAction(A, actionId), svc.confirmAction(A, actionId)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(orders.cancelOwnOrder).toHaveBeenCalledTimes(1);
  });

  it('an expired action is 410 and never runs', async () => {
    const { svc, actionId, orders } = await prepared();
    const later = new Date(Date.now() + PENDING_ACTION_TTL_MS + 1000);
    let status = 0;
    await svc.confirmAction(A, actionId, later).catch((e: any) => (status = e.status));
    expect(status).toBe(410);
    expect(orders.cancelOwnOrder).not.toHaveBeenCalled();
  });

  it('a cancelled action cannot be confirmed afterwards', async () => {
    const { svc, actionId, orders } = await prepared();
    expect((await svc.cancelAction(A, actionId)).status).toBe('CANCELLED');
    let status = 0;
    await svc.confirmAction(A, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(409);
    expect(orders.cancelOwnOrder).not.toHaveBeenCalled();
  });

  it('another user cannot cancel it either', async () => {
    const { svc, actionId } = await prepared();
    let status = 0;
    await svc.cancelAction(B, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(404);
  });

  it('a role that lost the right since the card was shown is refused (403)', async () => {
    const { svc, actionId, orders } = await prepared();
    let status = 0;
    await svc.confirmAction({ id: 'user-a', role: 'ADMIN' }, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(403);
    expect(orders.cancelOwnOrder).not.toHaveBeenCalled();
  });

  it('a failed execution releases the claim so the user can retry', async () => {
    const { svc, actionId, orders, db } = await prepared();
    orders.cancelOwnOrder.mockImplementationOnce(async () => {
      throw Object.assign(new Error('x'), { status: 400, response: { message: 'لا يمكن إلغاء الطلب في هذه المرحلة.' } });
    });
    let msg = '';
    await svc.confirmAction(A, actionId).catch((e: any) => (msg = e.response?.message));
    expect(msg).toBe('لا يمكن إلغاء الطلب في هذه المرحلة.');
    expect(db.drafts[0].postedAt).toBeNull();
    expect((await svc.confirmAction(A, actionId)).status).toBe('DONE');
  });

  it('at most 3 confirm cards per reply', async () => {
    const { svc } = setup();
    const s = svc.forUser(A, ctx);
    for (let i = 0; i < 3; i++) expect(((await s.execute('cancel_order', { order: 'MO-A1' })) as any).pendingConfirmation).toBe(true);
    expect(((await s.execute('cancel_order', { order: 'MO-A1' })) as any).code).toBe('TOO_MANY_ACTIONS');
  });
});

describe('account tools — place order', () => {
  it('re-prices the device cart on the server and checks out with the action id as the idempotency key', async () => {
    const { svc, orders } = setup();
    const s = svc.forUser(A, { locale: 'ar', cart: [{ itemId: 'i1', quantity: 2 }] });
    const data: any = await s.execute('place_order', { payment: 'FULL' });
    expect(data.pendingConfirmation).toBe(true);
    const card: any = s.drainCards()[0];
    expect(card.amount).toEqual({ value: 300, currency: 'EGP' });
    expect(orders.create).not.toHaveBeenCalled();

    const res = await svc.confirmAction(A, card.actionId);
    const [userId, dto, key] = orders.create.mock.calls[0] as any[];
    expect(userId).toBe('user-a');
    expect(dto.items).toEqual([{ itemId: 'i1', quantity: 2, expectedPrice: 150 }]);
    expect(dto.bankTransferAmount).toBe('FULL');
    expect(key).toBe(`chat-${card.actionId}`);
    expect(res.cart).toEqual({ removeItemIds: ['i1'] });
  });

  it('an empty cart prepares nothing', async () => {
    const { svc, db } = setup();
    const out: any = await svc.forUser(A, ctx).execute('place_order', { payment: 'FULL' });
    expect(out.code).toBe('EMPTY_CART');
    expect(db.drafts).toHaveLength(0);
  });

  it('payment must be FULL or DEPOSIT', async () => {
    const { svc } = setup();
    const out: any = await svc.forUser(A, { locale: 'ar', cart: [{ itemId: 'i1', quantity: 1 }] }).execute('place_order', { payment: 'CASH_ON_DELIVERY' });
    expect(out.code).toBe('INVALID_ARGS');
  });
});

describe('account tools — business without a trader profile', () => {
  it('maps the service 404 to NOT_FOUND (no stack, no data)', async () => {
    const { svc } = setup();
    expect(await svc.forUser({ id: 't1', role: 'TRADER' }, ctx).execute('get_business_inbox', {})).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});

describe('toolError / auditLine', () => {
  it('passes a localized 4xx message, hides 5xx details', () => {
    expect(toolError({ status: 400, response: { message: 'السلة فارغة', code: 'X' } })).toEqual({ ok: false, code: 'X', message: 'السلة فارغة' });
    expect(toolError(new Error('db password=secret'))).toEqual({ ok: false, code: 'FAILED' });
  });

  it('audit lines carry no raw user id and no arguments', () => {
    const line = auditLine({ event: 'tool', tool: 'cancel_order', risk: 'confirm', userId: 'user-a', role: 'CUSTOMER', outcome: 'OK', ms: 12 });
    expect(line).toContain('tool=cancel_order');
    expect(line.includes('user-a')).toBe(false);
  });
});

describe('account tools — team members acting for a business', () => {
  const owner = { id: 'trader-owner', role: 'TRADER' };
  const sales = { ...owner, member: { userId: 'member-s', role: 'SALES', businessId: 'tp-1' } };
  const accounts = { ...owner, member: { userId: 'member-a', role: 'ACCOUNTS', businessId: 'tp-1' } };

  it('members only get business tools their role allows (default deny)', () => {
    const s = toolsForMember('TRADER', 'SALES').map((t) => t.name);
    expect(s).toContain('send_offer');
    expect(s).toContain('get_business_inbox');
    expect(s.includes('get_my_orders')).toBe(false);
    expect(s.includes('place_order')).toBe(false);
    const a = declarationsForMember('TRADER', 'ACCOUNTS').map((t) => t.name);
    expect(a).toContain('get_business_inbox');
    expect(a.includes('send_offer')).toBe(false);
    expect(toolsForMember('TRADER', 'UNKNOWN')).toEqual([]);
  });

  it("a member cannot reach the owner's personal tools, nor a tool its role refuses", async () => {
    const { svc, orders, market } = setup();
    expect(await svc.forUser(sales, ctx).execute('get_my_requests', {})).toMatchObject({ code: 'NOT_ALLOWED' });
    expect(await svc.forUser(accounts, ctx).execute('send_offer', { request: 'PR-1', price: 100 })).toMatchObject({ code: 'NOT_ALLOWED' });
    expect(orders.findAll).not.toHaveBeenCalled();
    expect(market.submitOffer).not.toHaveBeenCalled();
  });

  it('SALES prepares an offer for the business; only that member confirms it, and it runs as the business', async () => {
    const { svc, market, db } = setup();
    const s = svc.forUser(sales, ctx);
    expect(((await s.execute('send_offer', { request: 'PR-1', price: 950 })) as any).pendingConfirmation).toBe(true);
    const { actionId } = s.drainCards()[0] as any;
    expect(db.drafts[0].userId).toBe('member-s');

    let status = 0;
    await svc.confirmAction(owner, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(404); // the owner did not ask for it
    await svc.confirmAction({ id: 'member-s', role: 'CUSTOMER' }, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(403); // no longer acting for the business
    await svc.confirmAction({ ...owner, member: { userId: 'member-s', role: 'ACCOUNTS', businessId: 'tp-1' } }, actionId).catch((e: any) => (status = e.status));
    expect(status).toBe(403); // role lost the right
    expect(market.submitOffer).not.toHaveBeenCalled();

    expect((await svc.confirmAction(sales, actionId)).status).toBe('DONE');
    expect(market.traderIdFor).toHaveBeenCalledWith('trader-owner');
    expect(market.submitOffer).toHaveBeenCalledWith('tp-1', 'r1', { options: [{ price: 950 }] });
  });

  it('get_factory_cabin_orders lists the factory orders with business-app and portal links', async () => {
    const { svc, cabin } = setup();
    const s = svc.forUser({ id: 'factory-owner', role: 'CABIN_MANUFACTURER' }, ctx);
    const out: any = await s.execute('get_factory_cabin_orders', {});
    expect(cabin.listManufacturerOrders).toHaveBeenCalledWith('tp-f', undefined);
    expect(out.orders[0].orderNumber).toBe('CAB-1');
    const card: any = s.drainCards()[0];
    expect(card.rows[0].link).toEqual({ portal: '/dashboard/cabin-orders/co1', app: '/factory/cabin-orders/co1' });
    expect(await svc.forUser({ id: 't', role: 'TRADER' }, ctx).execute('get_factory_cabin_orders', {})).toMatchObject({ code: 'NOT_ALLOWED' });
  });
});

describe('account tools — resolveActor', () => {
  it('owners and requests without X-Business-Id act as themselves', async () => {
    const { svc } = setup();
    expect(await svc.resolveActor({ id: 't1', role: 'TRADER' }, 'biz-1')).toEqual({ id: 't1', role: 'TRADER' });
    expect(await svc.resolveActor({ id: 'c1', role: 'CUSTOMER' }, undefined)).toEqual({ id: 'c1', role: 'CUSTOMER' });
    expect(await svc.resolveActor(undefined, 'biz-1')).toBeNull();
  });

  it('a header naming a business the user is not a member of is ignored (personal tools only)', async () => {
    const { svc, db } = setup();
    (db as any).businessMember = { findFirst: jest.fn(async () => null) };
    expect(await svc.resolveActor({ id: 'c1', role: 'CUSTOMER', isActive: true }, 'biz-1')).toEqual({ id: 'c1', role: 'CUSTOMER' });
  });
});
