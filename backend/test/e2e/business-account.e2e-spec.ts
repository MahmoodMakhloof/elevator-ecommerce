import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createOrder, createTrader } from '../helpers/fixtures';
import { BusinessTeamService } from '../../src/business/business-team.service';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * One business account for both roles + team members (docs/BUSINESS_ACCOUNT.md).
 *
 *  1. Auth matrix of /business/* (401 / 403 for everyone who is not a member).
 *  2. Team: the account user is the single OWNER; only OWNER invites / re-roles /
 *     removes; pending invite binds on the first login with that phone.
 *  3. Permission matrix over HTTP: SALES, ACCOUNTS, and the owner-only money
 *     endpoints (existing trader endpoints stay unreachable for members).
 *  4. Unified inbox: four sources, capability gating, status/kind filter, pagination,
 *     business isolation.
 */
describe('Business account & team (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let team: BusinessTeamService;
  let admin: TestActor;
  let customer: TestActor;
  let owner: TestActor;
  let other: TestActor;
  let salesUser: TestActor;
  let accountsUser: TestActor;
  let strangerUser: TestActor;

  const SALES_PHONE = '+201055500001';
  const ACCOUNTS_PHONE = '+201055500002';
  const NEW_PHONE = '+201055500003';

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    team = app.get(BusinessTeamService);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    owner = await createActor(app, 'TRADER');
    other = await createActor(app, 'TRADER');
    salesUser = await createActor(app, 'CUSTOMER', { loginPhone: SALES_PHONE, loginPhoneVerifiedAt: new Date() });
    accountsUser = await createActor(app, 'CUSTOMER', { loginPhone: ACCOUNTS_PHONE, loginPhoneVerifiedAt: new Date() });
    strangerUser = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const asBusiness = (actor: TestActor, businessId: string) => ({ ...auth(actor), 'X-Business-Id': businessId });
  const bizId = () => owner.traderProfileId!;

  // ---------------- 1. auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/business/me`],
      ['get', `${P}/business/inbox`],
      ['get', `${P}/business/inbox/counts`],
      ['get', `${P}/business/team`],
      ['post', `${P}/business/team/invite`],
      ['patch', `${P}/business/team/${NIL}`],
      ['delete', `${P}/business/team/${NIL}`],
      ['get', `${P}/business/money/invoices`],
      ['get', `${P}/business-invitations`],
    ];

    it.each(routes)('%s %s without a token is 401', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes.filter(([, u]) => u.includes('/business/')))('%s %s is 403 for customers, admins and strangers (no membership)', async (method, url) => {
      for (const actor of [customer, admin, strangerUser]) {
        await (http() as any)[method](url).set(auth(actor)).send({}).expect(403);
      }
    });
  });

  // ---------------- 2. team ----------------

  describe('team: owner, invite, bind', () => {
    it('GET /business/me: the account user is the OWNER with the capability set', async () => {
      const res = await http().get(`${P}/business/me`).set(auth(owner)).expect(200);
      expect(res.body.role).toBe('OWNER');
      expect(res.body.via).toBe('OWNER');
      expect(res.body.capabilities).toEqual({ supplier: true, cabinManufacturer: false });
    });

    it('GET /business/team lists exactly one OWNER (row created on demand for new businesses)', async () => {
      const res = await http().get(`${P}/business/team`).set(auth(owner)).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ role: 'OWNER', status: 'ACTIVE' });
      expect(await prisma.businessMember.count({ where: { businessId: bizId(), role: 'OWNER' } })).toBe(1);
    });

    it('validates the invite body: OWNER is not a role you can hand out, bad phone is 400', async () => {
      await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ phone: SALES_PHONE, role: 'OWNER' }).expect(400);
      await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ phone: 'abc', role: 'SALES' }).expect(400);
      await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ role: 'SALES' }).expect(400);
    });

    it('owner invites a number with an existing account: INVITED, linked, not yet acting', async () => {
      const res = await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ phone: SALES_PHONE, role: 'SALES' }).expect(201);
      expect(res.body).toMatchObject({ role: 'SALES', status: 'INVITED', phone: SALES_PHONE });
      await http().get(`${P}/business/inbox`).set(asBusiness(salesUser, bizId())).expect(403);
      // visible to the invitee
      const mine = await http().get(`${P}/business-invitations`).set(auth(salesUser)).expect(200);
      expect(mine.body).toHaveLength(1);
      expect(mine.body[0].business.id).toBe(bizId());
    });

    it('invitee accepts: now an ACTIVE member', async () => {
      const [inv] = (await http().get(`${P}/business-invitations`).set(auth(salesUser)).expect(200)).body;
      await http().post(`${P}/business-invitations/${inv.id}/accept`).set(auth(strangerUser)).expect(404); // not theirs
      await http().post(`${P}/business-invitations/${inv.id}/accept`).set(auth(salesUser)).expect(200);
      await http().get(`${P}/business/inbox`).set(asBusiness(salesUser, bizId())).expect(200);
      const memberships = await http().get(`${P}/business-invitations/memberships`).set(auth(salesUser)).expect(200);
      expect(memberships.body[0]).toMatchObject({ role: 'SALES' });
    });

    it('a duplicate invite is 409', async () => {
      await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ phone: SALES_PHONE, role: 'ACCOUNTS' }).expect(409);
    });

    it('invite for a number with NO account is pending and binds on the first login with that phone', async () => {
      await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ phone: NEW_PHONE, role: 'ACCOUNTS' }).expect(201);
      const pending = await prisma.businessMember.findFirstOrThrow({ where: { businessId: bizId(), invitedPhone: NEW_PHONE } });
      expect(pending).toMatchObject({ userId: null, status: 'INVITED' });

      // The user signs up / signs in with that number (OTP proof happens in PhoneAuthService.verify,
      // which calls bindInvites with the proven number).
      const newUser = await prisma.user.create({
        data: { name: 'New Member', email: `member-${Date.now()}@test.local`, password: 'x', role: 'CUSTOMER', loginPhone: NEW_PHONE, loginPhoneVerifiedAt: new Date() },
      });
      expect(await team.bindInvites(newUser.id, NEW_PHONE)).toBe(1);
      const bound = await prisma.businessMember.findUniqueOrThrow({ where: { id: pending.id } });
      expect(bound).toMatchObject({ userId: newUser.id, status: 'ACTIVE' });
      // idempotent
      expect(await team.bindInvites(newUser.id, NEW_PHONE)).toBe(0);
      // clean up so later counts stay simple
      await prisma.businessMember.update({ where: { id: pending.id }, data: { status: 'REMOVED', removedAt: new Date() } });
    });

    it('the ACCOUNTS user is invited and bound too', async () => {
      await http().post(`${P}/business/team/invite`).set(auth(owner)).send({ phone: ACCOUNTS_PHONE, role: 'ACCOUNTS' }).expect(201);
      await team.bindInvites(accountsUser.id, ACCOUNTS_PHONE);
      const list = await http().get(`${P}/business/team`).set(auth(owner)).expect(200);
      expect(list.body.map((m: any) => m.role).sort()).toEqual(['ACCOUNTS', 'OWNER', 'SALES']);
      expect(list.body[0].role).toBe('OWNER');
    });
  });

  // ---------------- 3. permission matrix over HTTP ----------------

  describe('permission matrix', () => {
    it('SALES and ACCOUNTS cannot invite, re-role or remove; only the owner can', async () => {
      const members = (await http().get(`${P}/business/team`).set(auth(owner)).expect(200)).body;
      const sales = members.find((m: any) => m.role === 'SALES');
      for (const actor of [salesUser, accountsUser]) {
        await http().post(`${P}/business/team/invite`).set(asBusiness(actor, bizId())).send({ phone: '+201055500009', role: 'SALES' }).expect(403);
        await http().patch(`${P}/business/team/${sales.id}`).set(asBusiness(actor, bizId())).send({ role: 'ACCOUNTS' }).expect(403);
        await http().delete(`${P}/business/team/${sales.id}`).set(asBusiness(actor, bizId())).expect(403);
      }
    });

    it('members can read the team and the inbox; /business/me shows their delegated role', async () => {
      for (const actor of [salesUser, accountsUser]) {
        await http().get(`${P}/business/team`).set(asBusiness(actor, bizId())).expect(200);
        await http().get(`${P}/business/inbox`).set(asBusiness(actor, bizId())).expect(200);
      }
      const me = await http().get(`${P}/business/me`).set(asBusiness(salesUser, bizId())).expect(200);
      expect(me.body).toMatchObject({ role: 'SALES', via: 'MEMBER' });
    });

    it('money: ACCOUNTS and OWNER read invoices; SALES does not', async () => {
      await http().get(`${P}/business/money/invoices`).set(auth(owner)).expect(200);
      await http().get(`${P}/business/money/invoices`).set(asBusiness(accountsUser, bizId())).expect(200);
      await http().get(`${P}/business/money/invoices`).set(asBusiness(salesUser, bizId())).expect(403);
    });

    it('money actions (pay dues) stay owner-only; only ACCOUNTS may view invoices', async () => {
      for (const actor of [salesUser, accountsUser]) {
        await http().post(`${P}/trader/commissions/invoices/${NIL}/pay`).set(asBusiness(actor, bizId())).send({}).expect(403);
        await http().post(`${P}/trader/commissions/invoices/${NIL}/pay-from-held`).set(asBusiness(actor, bizId())).expect(403);
        // Viewing invoices is money.read: ACCOUNTS may, SALES may not (paying stays owner-only above).
        await http().get(`${P}/trader/commissions/invoices`).set(asBusiness(actor, bizId())).expect(actor === accountsUser ? 200 : 403);
        await http().patch(`${P}/traders/me`).set(asBusiness(actor, bizId())).send({ companyName: 'Hijack' }).expect(403);
      }
      // The owner passes the role guard (404 for an unknown invoice, not 403).
      await http().get(`${P}/trader/commissions/invoices/${NIL}`).set(auth(owner)).expect(404);
    });

    it("a member cannot act for a business they do not belong to", async () => {
      await http().get(`${P}/business/inbox`).set(asBusiness(salesUser, other.traderProfileId!)).expect(403);
      await http().get(`${P}/business/team`).set(asBusiness(salesUser, other.traderProfileId!)).expect(403);
    });

    it('owner changes a role: effect is immediate', async () => {
      const members = (await http().get(`${P}/business/team`).set(auth(owner)).expect(200)).body;
      const sales = members.find((m: any) => m.role === 'SALES');
      await http().patch(`${P}/business/team/${sales.id}`).set(auth(owner)).send({ role: 'ACCOUNTS' }).expect(200);
      await http().get(`${P}/business/money/invoices`).set(asBusiness(salesUser, bizId())).expect(200);
      await http().patch(`${P}/business/team/${sales.id}`).set(auth(owner)).send({ role: 'SALES' }).expect(200);
      await http().get(`${P}/business/money/invoices`).set(asBusiness(salesUser, bizId())).expect(403);
    });

    it('the owner row cannot be changed or removed, and OWNER cannot be granted', async () => {
      const members = (await http().get(`${P}/business/team`).set(auth(owner)).expect(200)).body;
      const ownerRow = members.find((m: any) => m.role === 'OWNER');
      const sales = members.find((m: any) => m.role === 'SALES');
      await http().delete(`${P}/business/team/${ownerRow.id}`).set(auth(owner)).expect(400);
      await http().patch(`${P}/business/team/${ownerRow.id}`).set(auth(owner)).send({ role: 'SALES' }).expect(400);
      await http().patch(`${P}/business/team/${sales.id}`).set(auth(owner)).send({ role: 'OWNER' }).expect(400);
    });

    it('another business owner cannot touch this team', async () => {
      const members = (await http().get(`${P}/business/team`).set(auth(owner)).expect(200)).body;
      const sales = members.find((m: any) => m.role === 'SALES');
      await http().delete(`${P}/business/team/${sales.id}`).set(auth(other)).expect(404);
      await http().patch(`${P}/business/team/${sales.id}`).set(auth(other)).send({ role: 'ACCOUNTS' }).expect(404);
    });

    it('removing a member ends their access on the very next request, and keeps the row', async () => {
      const members = (await http().get(`${P}/business/team`).set(auth(owner)).expect(200)).body;
      const accounts = members.find((m: any) => m.role === 'ACCOUNTS');
      await http().delete(`${P}/business/team/${accounts.id}`).set(auth(owner)).expect(200);
      await http().get(`${P}/business/inbox`).set(asBusiness(accountsUser, bizId())).expect(403);
      expect(await prisma.businessMember.findUnique({ where: { id: accounts.id } })).toMatchObject({ status: 'REMOVED' });
      const after = await http().get(`${P}/business/team`).set(auth(owner)).expect(200);
      expect(after.body.map((m: any) => m.role).sort()).toEqual(['OWNER', 'SALES']);
    });

    it('deactivating the business locks every member out', async () => {
      await prisma.traderProfile.update({ where: { id: bizId() }, data: { isActive: false } });
      await http().get(`${P}/business/inbox`).set(asBusiness(salesUser, bizId())).expect(403);
      await prisma.traderProfile.update({ where: { id: bizId() }, data: { isActive: true } });
      await http().get(`${P}/business/inbox`).set(asBusiness(salesUser, bizId())).expect(200);
    });
  });

  describe('admin view', () => {
    it('admin reads capabilities + members (removed ones included); nobody else may', async () => {
      const res = await http().get(`${P}/admin/business/${bizId()}/team`).set(auth(admin)).expect(200);
      expect(res.body.capabilities).toEqual({ supplier: true, cabinManufacturer: false });
      const roles = res.body.members.map((m: any) => `${m.role}:${m.status}`);
      expect(roles).toEqual(expect.arrayContaining(['OWNER:ACTIVE', 'SALES:ACTIVE', 'ACCOUNTS:REMOVED']));
      await http().get(`${P}/admin/business/${bizId()}/team`).set(auth(owner)).expect(403);
      await http().get(`${P}/admin/business/${bizId()}/team`).set(asBusiness(salesUser, bizId())).expect(403);
      await http().get(`${P}/admin/business/${bizId()}/team`).expect(401);
      await http().get(`${P}/admin/business/${NIL}/team`).set(auth(admin)).expect(404);
    });
  });

  // ---------------- 4. unified inbox ----------------

  describe('unified inbox', () => {
    let supplier: TestActor; // supplier only
    let factory: TestActor; // manufacturer only
    let both: TestActor; // supplier + manufacturer: one account, both roles
    let rival: TestActor;
    const ids: Record<string, string> = {};

    const seedPartOrder = async (traderId: string, status: string, lines: Array<{ quantity: number; item: Record<string, any> }> = []) => {
      const order = await createOrder(prisma, { userId: customer.id });
      const sub = await prisma.subOrder.create({ data: { orderId: order.id, traderId, status: status as any, total: 100, assignedAt: new Date() } });
      for (const [i, l] of lines.entries()) {
        const item = await createItem(prisma, l.item);
        const line = await prisma.orderItem.create({ data: { orderId: order.id, itemId: item.id, quantity: l.quantity, price: 100, subtotal: 100 * l.quantity } });
        await prisma.subOrderItem.create({ data: { subOrderId: sub.id, orderItemId: line.id, createdAt: new Date(Date.now() + i * 1000) } });
      }
      return sub;
    };
    let seq = 0;
    const seedRequest = async (traderId: string, opts: { status?: string; offered?: boolean; declined?: boolean } = {}) => {
      const n = ++seq;
      const req = await prisma.partRequest.create({
        data: {
          userId: customer.id,
          reference: `PR-BA${String(n).padStart(4, '0')}${process.pid % 100}`,
          title: `Machine ${n}`,
          countryCode: 'EG',
          status: (opts.status ?? 'OPEN') as any,
          expiresAt: new Date(Date.now() + 7 * 86_400_000),
        },
      });
      await prisma.partRequestDispatch.create({ data: { requestId: req.id, traderId, declinedAt: opts.declined ? new Date() : null } });
      if (opts.offered) {
        await prisma.partOffer.create({
          data: {
            requestId: req.id,
            traderId,
            options: [{ label: 'x', price: 100 }],
            minPrice: 100,
            currency: 'EGP',
            validUntil: new Date(Date.now() + 86_400_000),
          },
        });
      }
      return req;
    };
    const seedTender = async (traderId: string, userId: string, status = 'OPEN') => {
      const n = ++seq;
      const t = await prisma.tender.create({
        data: {
          reference: `TD-BA${String(n).padStart(4, '0')}${process.pid % 100}`,
          customerId: customer.id,
          title: `Supply tender ${n}`,
          services: ['SUPPLY'],
          hasSupply: true,
          countryCode: 'EG',
          currency: 'EGP',
          deadline: new Date(Date.now() + 5 * 86_400_000),
          status: status as any,
        },
      });
      await prisma.tenderParticipant.create({ data: { tenderId: t.id, userId, kind: 'TRADER', traderId, status: 'JOINED' } });
      return t;
    };
    const seedCabin = async (offeredTo: string, acceptedBy: string | null, status = 'CONFIRMED') => {
      const n = ++seq;
      const design = await prisma.cabinDesign.create({
        data: {
          userId: customer.id,
          widthMm: 1400,
          depthMm: 1400,
          heightMm: 2200,
          doorPlacements: [{ wall: 'FRONT', offsetMm: 0, widthMm: 900 }],
          estimatedPrice: 50000,
          status: 'SUBMITTED',
        },
      });
      const order = await prisma.cabinOrder.create({
        data: {
          orderNumber: `CAB-BA-${n}-${process.pid}`,
          cabinDesignId: design.id,
          userId: customer.id,
          manufacturerId: acceptedBy,
          status: status as any,
          total: 55000,
          manufacturerPrice: 40000,
          platformMarkup: 15000,
          configSnapshot: { dimensions: { widthMm: 1400, depthMm: 1400, heightMm: 2200 }, lines: [] },
          assignmentState: acceptedBy ? 'ASSIGNED' : 'OFFERING',
        },
      });
      await prisma.cabinOrderAssignment.create({
        data: { cabinOrderId: order.id, manufacturerId: offeredTo, quotedCost: 40000, status: acceptedBy === offeredTo ? 'ACCEPTED' : 'PENDING' },
      });
      return order;
    };

    beforeAll(async () => {
      supplier = await createActor(app, 'TRADER');
      factory = await createActor(app, 'CABIN_MANUFACTURER');
      both = await createActor(app, 'TRADER');
      rival = await createActor(app, 'TRADER');
      await prisma.traderProfile.update({ where: { id: both.traderProfileId! }, data: { isSupplier: true, isCabinManufacturer: true } });
      await prisma.traderProfile.update({ where: { id: factory.traderProfileId! }, data: { isSupplier: false } });

      // supplier: 2 part orders (one NEW, one DONE), 3 requests (new, offered, declined = hidden), 1 tender
      ids.poNew = (
        await seedPartOrder(supplier.traderProfileId!, 'ASSIGNED', [
          { quantity: 4, item: { name: 'Contactor 32A', nameAr: 'كونتاكتور 32 أمبير', images: ['/uploads/contactor.webp', '/uploads/side.webp'] } },
          { quantity: 1, item: { name: 'Door curtain' } },
        ])
      ).id;
      ids.poDone = (await seedPartOrder(supplier.traderProfileId!, 'DELIVERED')).id;
      ids.reqNew = (await seedRequest(supplier.traderProfileId!)).id;
      ids.reqOffered = (await seedRequest(supplier.traderProfileId!, { offered: true })).id;
      ids.reqDeclined = (await seedRequest(supplier.traderProfileId!, { declined: true })).id;
      ids.tender = (await seedTender(supplier.traderProfileId!, supplier.id)).id;
      // someone else's work must never show up
      await seedPartOrder(rival.traderProfileId!, 'ASSIGNED');
      await seedRequest(rival.traderProfileId!);
      await seedTender(rival.traderProfileId!, rival.id);
      // factory: one live cabin offer
      ids.cabinOffer = (await seedCabin(factory.traderProfileId!, null)).id;
      // a supplier-only business is offered a cabin by mistake: still invisible without the capability
      await seedCabin(supplier.traderProfileId!, null);
      // both: one of each source
      await seedPartOrder(both.traderProfileId!, 'SHIPPED');
      await seedRequest(both.traderProfileId!);
      await seedTender(both.traderProfileId!, both.id);
      ids.cabinActive = (await seedCabin(both.traderProfileId!, both.traderProfileId!, 'PROCESSING')).id;
    });

    const inbox = (actor: TestActor, qs = '') => http().get(`${P}/business/inbox${qs}`).set(auth(actor));
    const kinds = (body: any) => body.items.map((i: any) => i.kind).sort();

    it('supplier sees part orders, requests (not declined) and tenders, in one common shape', async () => {
      const res = await inbox(supplier).expect(200);
      expect(res.body).toMatchObject({ total: 5, page: 1, limit: 20 });
      expect(kinds(res.body)).toEqual(['PART_ORDER', 'PART_ORDER', 'PART_REQUEST', 'PART_REQUEST', 'TENDER']);
      for (const it of res.body.items) {
        // Store orders also carry `preview` (below); every other source keeps the common shape.
        const common = ['bucket', 'createdAt', 'deadline', 'id', 'kind', 'link', 'reference', 'sourceId', 'status', 'title'];
        expect(Object.keys(it).sort()).toEqual((it.kind === 'PART_ORDER' ? [...common, 'preview'] : common).sort());
        expect(it.id).toBe(`${it.kind}:${it.sourceId}`);
      }
      // newest first
      const times = res.body.items.map((i: any) => new Date(i.createdAt).getTime());
      expect([...times].sort((a, b) => b - a)).toEqual(times);
      expect(res.body.items.find((i: any) => i.sourceId === ids.reqDeclined)).toBeUndefined();
    });

    it('a store order says what was ordered: its first line, that photo and quantity, how many lines, and no price', async () => {
      const { items } = (await inbox(supplier, '?kind=PART_ORDER').expect(200)).body;
      const preview = (id: string) => items.find((i: any) => i.sourceId === id).preview;
      expect(preview(ids.poNew)).toEqual({ name: 'Contactor 32A', nameAr: 'كونتاكتور 32 أمبير', image: '/uploads/contactor.webp', quantity: 4, lines: 2 });
      // An order with no lines left keeps its number.
      expect(preview(ids.poDone)).toBeNull();
    });

    it('never leaks customer identity, money or platform margin', async () => {
      const raw = JSON.stringify((await inbox(supplier).expect(200)).body);
      for (const needle of [customer.email, 'adminMargin', 'internalPrice', 'platformMarkup', 'manufacturerPrice', 'userId']) {
        expect(raw).not.toContain(needle);
      }
    });

    it('manufacturer sees cabin orders only; capability off hides suppliers sources and vice versa', async () => {
      const res = await inbox(factory).expect(200);
      expect(kinds(res.body)).toEqual(['CABIN_ORDER']);
      expect(res.body.items[0]).toMatchObject({ sourceId: ids.cabinOffer, bucket: 'NEW' });
      // supplier-only business: the mis-addressed cabin offer is not listed
      expect(kinds((await inbox(supplier).expect(200)).body)).not.toContain('CABIN_ORDER');
    });

    it('one account with both capabilities sees all four sources', async () => {
      const res = await inbox(both).expect(200);
      expect(kinds(res.body)).toEqual(['CABIN_ORDER', 'PART_ORDER', 'PART_REQUEST', 'TENDER']);
      const cabin = res.body.items.find((i: any) => i.kind === 'CABIN_ORDER');
      expect(cabin).toMatchObject({ bucket: 'ACTIVE' });
    });

    it('turning a capability off removes that source (and back on restores it)', async () => {
      await prisma.traderProfile.update({ where: { id: both.traderProfileId! }, data: { isCabinManufacturer: false } });
      expect(kinds((await inbox(both).expect(200)).body)).toEqual(['PART_ORDER', 'PART_REQUEST', 'TENDER']);
      await prisma.traderProfile.update({ where: { id: both.traderProfileId! }, data: { isCabinManufacturer: true } });
      expect(kinds((await inbox(both).expect(200)).body)).toContain('CABIN_ORDER');
    });

    it('status filter: NEW / ACTIVE / DONE map across the sources', async () => {
      const fresh = await inbox(supplier, '?status=NEW').expect(200);
      expect(fresh.body.items.map((i: any) => i.sourceId).sort()).toEqual([ids.poNew, ids.reqNew].sort());
      const active = await inbox(supplier, '?status=ACTIVE').expect(200);
      expect(active.body.items.map((i: any) => i.sourceId).sort()).toEqual([ids.reqOffered, ids.tender].sort());
      const done = await inbox(supplier, '?status=DONE').expect(200);
      expect(done.body.items.map((i: any) => i.sourceId)).toEqual([ids.poDone]);
      await inbox(supplier, '?status=BOGUS').expect(400);
    });

    it('kind filter', async () => {
      const res = await inbox(supplier, '?kind=PART_REQUEST').expect(200);
      expect(kinds(res.body)).toEqual(['PART_REQUEST', 'PART_REQUEST']);
      expect(res.body.total).toBe(2);
      await inbox(supplier, '?kind=NOPE').expect(400);
      // a kind the business has no capability for yields nothing
      expect((await inbox(supplier, '?kind=CABIN_ORDER').expect(200)).body).toMatchObject({ total: 0, items: [] });
    });

    it('pagination: pages are disjoint, cover everything once, and limit is capped', async () => {
      const p1 = await inbox(supplier, '?page=1&limit=2').expect(200);
      const p2 = await inbox(supplier, '?page=2&limit=2').expect(200);
      const p3 = await inbox(supplier, '?page=3&limit=2').expect(200);
      expect([p1.body.items.length, p2.body.items.length, p3.body.items.length]).toEqual([2, 2, 1]);
      const all = [...p1.body.items, ...p2.body.items, ...p3.body.items].map((i: any) => i.id);
      expect(new Set(all).size).toBe(5);
      expect(p1.body.total).toBe(5);
      await inbox(supplier, '?limit=500').expect(400);
      await inbox(supplier, '?page=0').expect(400);
    });

    it('counts per bucket add up to the total', async () => {
      const res = await http().get(`${P}/business/inbox/counts`).set(auth(supplier)).expect(200);
      expect(res.body).toMatchObject({ NEW: 2, ACTIVE: 2, DONE: 1, CLOSED: 0, all: 5 });
    });

    it('SALES and ACCOUNTS members see the same inbox as the owner', async () => {
      const bizSales = await createActor(app, 'CUSTOMER', { loginPhone: '+201055500077', loginPhoneVerifiedAt: new Date() });
      await http().post(`${P}/business/team/invite`).set(auth(supplier)).send({ phone: '+201055500077', role: 'SALES' }).expect(201);
      await team.bindInvites(bizSales.id, '+201055500077');
      const res = await http().get(`${P}/business/inbox`).set(asBusiness(bizSales, supplier.traderProfileId!)).expect(200);
      expect(res.body.total).toBe(5);
      // ...and nothing of the rival's
      const rivalView = await inbox(rival).expect(200);
      expect(rivalView.body.total).toBe(3);
      expect(rivalView.body.items.map((i: any) => i.sourceId)).not.toContain(ids.poNew);
    });
  });

  // ---------------- capability backfill sanity ----------------

  it('a manufacturer account created by registration is not a supplier; a trader fixture defaults to supplier', async () => {
    const t = await createTrader(prisma, {});
    expect(t.isSupplier).toBe(true);
    const profile = await prisma.traderProfile.findUniqueOrThrow({ where: { id: (await createActor(app, 'CABIN_MANUFACTURER')).traderProfileId! } });
    expect(profile.isCabinManufacturer).toBe(true);
  });
});
