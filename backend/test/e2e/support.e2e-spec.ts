import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('Support (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customerA: TestActor;
  let customerB: TestActor;
  let ticketAId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
    admin = await createActor(app, 'ADMIN');
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');

    // Seed one ticket per customer through the API (covers createTicket happy path).
    const resA = await request(app.getHttpServer())
      .post(`${P}/support/tickets`)
      .set(auth(customerA))
      .send({ title: 'A ticket', message: 'Elevator stuck', category: 'technical' })
      .expect(201);
    ticketAId = resA.body.id;

    await request(app.getHttpServer())
      .post(`${P}/support/tickets`)
      .set(auth(customerB))
      .send({ title: 'B ticket', message: 'Wrong invoice' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------------------------------------------------------
  // POST /support/tickets
  // ---------------------------------------------------------------
  describe('POST /support/tickets', () => {
    it('401: without token', async () => {
      await http()
        .post(`${P}/support/tickets`)
        .send({ title: 'x', message: 'y' })
        .expect(401);
    });

    it('400: missing title', async () => {
      await http()
        .post(`${P}/support/tickets`)
        .set(auth(customerA))
        .send({ message: 'no title' })
        .expect(400);
    });

    it('400: missing message', async () => {
      await http()
        .post(`${P}/support/tickets`)
        .set(auth(customerA))
        .send({ title: 'no message' })
        .expect(400);
    });

    it('201: creates an OPEN ticket owned by the caller and notifies admin', async () => {
      const res = await http()
        .post(`${P}/support/tickets`)
        .set(auth(customerA))
        .send({ title: 'New ticket', message: 'Details here' })
        .expect(201);

      expect(res.body).toMatchObject({
        title: 'New ticket',
        message: 'Details here',
        status: 'OPEN',
        userId: customerA.id,
      });
      expect(res.body.user.email).toBe(customerA.email);

      // Admin notification row (userId & traderId both null) was created.
      const notif = await getPrisma(app).notification.findFirst({
        where: {
          type: 'SUPPORT_TICKET_CREATED',
          userId: null,
          traderId: null,
          metadata: { path: '$.ticketId', equals: res.body.id },
        },
      });
      expect(notif).not.toBeNull();
    });
  });

  // ---------------------------------------------------------------
  // GET /support/tickets
  // ---------------------------------------------------------------
  describe('GET /support/tickets', () => {
    it('401: without token', async () => {
      await http().get(`${P}/support/tickets`).expect(401);
    });

    it('200: customer sees only own tickets', async () => {
      const res = await http()
        .get(`${P}/support/tickets`)
        .set(auth(customerB))
        .expect(200);

      expect(res.body.length).toBeGreaterThanOrEqual(1);
      for (const t of res.body) {
        expect(t.userId).toBe(customerB.id);
      }
    });

    it('200: admin sees all tickets with reporter info', async () => {
      const res = await http()
        .get(`${P}/support/tickets`)
        .set(auth(admin))
        .expect(200);

      const owners = res.body.map((t: any) => t.userId);
      expect(owners).toEqual(
        expect.arrayContaining([customerA.id, customerB.id]),
      );
      expect(res.body[0].user).toBeDefined();
    });
  });

  // ---------------------------------------------------------------
  // GET /support/tickets/:id (owner + admin only)
  // ---------------------------------------------------------------
  describe('GET /support/tickets/:id', () => {
    it('401: without token', async () => {
      await http().get(`${P}/support/tickets/${ticketAId}`).expect(401);
    });

    it('200: owner reads own ticket', async () => {
      const res = await http()
        .get(`${P}/support/tickets/${ticketAId}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.id).toBe(ticketAId);
      expect(res.body.userId).toBe(customerA.id);
    });

    it('403: another customer cannot read it (IDOR)', async () => {
      await http()
        .get(`${P}/support/tickets/${ticketAId}`)
        .set(auth(customerB))
        .expect(403);
    });

    it('200: admin can read any ticket', async () => {
      const res = await http()
        .get(`${P}/support/tickets/${ticketAId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(ticketAId);
    });

    it('404: nonexistent ticket', async () => {
      await http()
        .get(`${P}/support/tickets/00000000-0000-0000-0000-000000000000`)
        .set(auth(admin))
        .expect(404);
    });
  });

  // ---------------------------------------------------------------
  // PATCH /support/tickets/:id/status (admin only)
  // ---------------------------------------------------------------
  describe('PATCH /support/tickets/:id/status', () => {
    it('401: without token', async () => {
      await http()
        .patch(`${P}/support/tickets/${ticketAId}/status`)
        .send({ status: 'RESOLVED' })
        .expect(401);
    });

    it('403: ticket owner (customer) cannot change status', async () => {
      await http()
        .patch(`${P}/support/tickets/${ticketAId}/status`)
        .set(auth(customerA))
        .send({ status: 'RESOLVED' })
        .expect(403);
    });

    it('200: admin transitions OPEN -> PENDING -> RESOLVED', async () => {
      let res = await http()
        .patch(`${P}/support/tickets/${ticketAId}/status`)
        .set(auth(admin))
        .send({ status: 'PENDING' })
        .expect(200);
      expect(res.body.status).toBe('PENDING');

      res = await http()
        .patch(`${P}/support/tickets/${ticketAId}/status`)
        .set(auth(admin))
        .send({ status: 'RESOLVED' })
        .expect(200);
      expect(res.body.status).toBe('RESOLVED');

      const db = await getPrisma(app).supportTicket.findUnique({
        where: { id: ticketAId },
      });
      expect(db!.status).toBe('RESOLVED');
    });

    it('400: invalid status value is rejected and ticket unchanged', async () => {
      const before = await getPrisma(app).supportTicket.findUnique({
        where: { id: ticketAId },
      });

      await http()
        .patch(`${P}/support/tickets/${ticketAId}/status`)
        .set(auth(admin))
        .send({ status: 'NOT_A_STATUS' })
        .expect(400);

      const db = await getPrisma(app).supportTicket.findUnique({
        where: { id: ticketAId },
      });
      expect(db!.status).toBe(before!.status);
    });

    it('404: nonexistent ticket', async () => {
      await http()
        .patch(`${P}/support/tickets/00000000-0000-0000-0000-000000000000/status`)
        .set(auth(admin))
        .send({ status: 'CLOSED' })
        .expect(404);
    });
  });

  describe('ticket message thread', () => {
    let ticketId: string;
    let trader: TestActor;
    let traderTicketId: string;

    beforeAll(async () => {
      const res = await http()
        .post(`${P}/support/tickets`)
        .set(auth(customerA))
        .send({ title: 'Thread ticket', message: 'first' })
        .expect(201);
      ticketId = res.body.id;
      trader = await createActor(app, 'TRADER');
      const t = await http()
        .post(`${P}/support/tickets`)
        .set(auth(trader))
        .send({ title: 'Supplier ticket', message: 'payout question' })
        .expect(201);
      traderTicketId = t.body.id;
    });

    it('401 without token; 403 for a non-owner', async () => {
      await http().get(`${P}/support/tickets/${ticketId}/messages`).expect(401);
      await http().get(`${P}/support/tickets/${ticketId}/messages`).set(auth(customerB)).expect(403);
      await http()
        .post(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(customerB))
        .send({ body: 'intrude' })
        .expect(403);
    });

    it('400 for an empty body; 404 unknown ticket', async () => {
      await http()
        .post(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(customerA))
        .send({ body: '   ' })
        .expect(400);
      await http()
        .get(`${P}/support/tickets/00000000-0000-0000-0000-000000000000/messages`)
        .set(auth(admin))
        .expect(404);
    });

    it('owner replies -> admins notified; admin replies -> customer notified; thread ordered', async () => {
      const prisma = getPrisma(app);
      const own = await http()
        .post(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(customerA))
        .send({ body: 'any update?' })
        .expect(201);
      expect(own.body).toMatchObject({ authorRole: 'CUSTOMER', isMine: true, body: 'any update?' });
      const adminNote = await prisma.notification.findFirst({
        where: { userId: null, traderId: null, type: 'SUPPORT_TICKET_UPDATED', link: `/dashboard/support/${ticketId}` },
      });
      expect(adminNote).not.toBeNull();

      await http()
        .post(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(admin))
        .send({ body: 'we are on it' })
        .expect(201);
      const customerNote = await prisma.notification.findFirst({
        where: { userId: customerA.id, type: 'SUPPORT_TICKET_UPDATED', link: `/support/${ticketId}` },
      });
      expect(customerNote).not.toBeNull();

      const thread = await http()
        .get(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(customerA))
        .expect(200);
      expect(thread.body.map((m: any) => m.body)).toEqual(['any update?', 'we are on it']);
      expect(thread.body[1].authorName).toBe('فريق الدعم');

      const adminView = await http()
        .get(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(admin))
        .expect(200);
      expect(adminView.body).toHaveLength(2);
    });

    it('trader-owned ticket: admin reply and status change notify via traderId', async () => {
      const prisma = getPrisma(app);
      await http()
        .post(`${P}/support/tickets/${traderTicketId}/messages`)
        .set(auth(admin))
        .send({ body: 'payout is scheduled' })
        .expect(201);
      await http()
        .patch(`${P}/support/tickets/${traderTicketId}/status`)
        .set(auth(admin))
        .send({ status: 'RESOLVED' })
        .expect(200);
      const notes = await prisma.notification.findMany({
        where: { traderId: trader.traderProfileId!, link: `/dashboard/support/${traderTicketId}` },
      });
      expect(notes).toHaveLength(2);
    });

    it('400: cannot reply on a CLOSED ticket', async () => {
      await http()
        .patch(`${P}/support/tickets/${ticketId}/status`)
        .set(auth(admin))
        .send({ status: 'CLOSED' })
        .expect(200);
      await http()
        .post(`${P}/support/tickets/${ticketId}/messages`)
        .set(auth(customerA))
        .send({ body: 'hello?' })
        .expect(400);
    });
  });
});
