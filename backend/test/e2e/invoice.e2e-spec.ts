import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createOrder } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Client-facing invoices (src/payments/invoice.controller.ts, @Controller('invoices')).
 * Routes:
 *   GET  /invoices              JwtAuthGuard           — role-filtered list
 *   GET  /invoices/:id          JwtAuthGuard           — getInvoice (NO owner check)
 *   GET  /invoices/:id/html     JwtAuthGuard           — rendered HTML
 *   POST /invoices/:id/send     JwtAuthGuard+Roles(TRADER,ADMIN)
 *   GET  /invoices/public/:id   NO GUARD               — public invoice + html
 *
 * EXTRA-DEPTH findings (known-open hardening items):
 *  - getInvoice does NO ownership check → GET /invoices/:id is an IDOR + PII
 *    leak (any logged-in user reads any invoice incl. owner name/email/phone).
 *  - GET /invoices/public/:id has NO auth at all → unauthenticated PII leak.
 *  - listInvoices: a TRADER with no profile / unknown role falls through to an
 *    empty `where` and sees EVERY invoice.
 *  Atomicity note: the Invoice model stores line items as a JSON column on the
 *  row (no child InvoiceItem table) and InvoiceService performs no create, so
 *  invoice creation is inherently single-row atomic — there is no orphan-row
 *  surface to test here.
 */
describe('Invoices (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customerA: TestActor;
  let customerB: TestActor;
  let admin: TestActor;

  // Helper: insert an Invoice row owned by `user`, backed by a real Order so
  // the HTML/public/send paths (which re-fetch the order + user) work.
  const makeInvoice = async (user: TestActor, overrides: Record<string, any> = {}) => {
    const order = await createOrder(prisma, {
      userId: user.id,
      total: 1234,
      paymentMethod: 'CASH_ON_DELIVERY',
    });
    const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return prisma.invoice.create({
      data: {
        invoiceNumber: `INV-E2E-${n}`,
        orderId: order.id,
        userId: user.id,
        subtotal: 1000,
        total: 1234,
        items: [{ name: 'Test line', quantity: 1, unitPrice: 1000, subtotal: 1000 }],
        clientName: 'Secret Client',
        clientPhone: '01099999999',
        clientAddress: 'Confidential address',
        ...overrides,
      },
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- auth ----------------

  describe('auth', () => {
    it('GET /invoices -> 401 without a token', async () => {
      await http().get(`${P}/invoices`).expect(401);
    });

    it('GET /invoices/:id -> 401 without a token', async () => {
      await http().get(`${P}/invoices/${NIL}`).expect(401);
    });

    it('POST /invoices/:id/send -> 401 without a token', async () => {
      await http().post(`${P}/invoices/${NIL}/send`).expect(401);
    });

    it('POST /invoices/:id/send -> 403 as CUSTOMER (TRADER/ADMIN only)', async () => {
      await http()
        .post(`${P}/invoices/${NIL}/send`)
        .set(auth(customerA))
        .expect(403);
    });
  });

  // ---------------- GET /invoices/:id ----------------

  describe('GET /invoices/:id', () => {
    it('404 for a non-existent invoice', async () => {
      await http().get(`${P}/invoices/${NIL}`).set(auth(customerA)).expect(404);
    });

    it('200: owner reads their own invoice', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .get(`${P}/invoices/${inv.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.id).toBe(inv.id);
      expect(res.body.invoiceNumber).toBe(inv.invoiceNumber);
    });

    // FIXED: src/payments/invoice.service.ts getInvoice now takes a caller
    // context and invoice.controller.ts:GET /invoices/:id threads it through, so
    // a non-owner non-admin is rejected. (Previously an IDOR + PII leak.)
    it('customer B must NOT read customer A’s invoice (IDOR/PII)', async () => {
      const inv = await makeInvoice(customerA);
      await http()
        .get(`${P}/invoices/${inv.id}`)
        .set(auth(customerB))
        .expect((r) => {
          if (r.status !== 403 && r.status !== 404) {
            throw new Error(`expected 403/404, got ${r.status} (IDOR — invoice leaked)`);
          }
        });
    });
  });

  // ---------------- GET /invoices/public/:id ----------------

  describe('GET /invoices/public/:id', () => {
    it('404 for a non-existent invoice (authenticated)', async () => {
      await http().get(`${P}/invoices/public/${NIL}`).set(auth(admin)).expect(404);
    });

    // FIXED: src/payments/invoice.controller.ts — the "public" route now has a
    // JwtAuthGuard and enforces owner/admin ownership in the service, so an
    // UNAUTHENTICATED caller no longer gets the full invoice object + PII.
    it('public route requires auth (401 without a token)', async () => {
      const inv = await makeInvoice(customerA);
      await http().get(`${P}/invoices/public/${inv.id}`).expect(401);
    });

    it('public route rejects a non-owner non-admin (403, no PII leak)', async () => {
      const inv = await makeInvoice(customerA);
      await http()
        .get(`${P}/invoices/public/${inv.id}`)
        .set(auth(customerB))
        .expect((r) => {
          if (r.status !== 403 && r.status !== 404) {
            throw new Error(`expected 403/404, got ${r.status} (public PII leak)`);
          }
        });
    });

    it('owner reads their own invoice + html via the public route', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .get(`${P}/invoices/public/${inv.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.invoice.id).toBe(inv.id);
      expect(typeof res.body.html).toBe('string');
    });
  });

  // ---------------- GET /invoices/:id/html ----------------

  describe('GET /invoices/:id/html', () => {
    it('401 without a token', async () => {
      const inv = await makeInvoice(customerA);
      await http().get(`${P}/invoices/${inv.id}/html`).expect(401);
    });

    it('owner reads their own invoice HTML', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .get(`${P}/invoices/${inv.id}/html`)
        .set(auth(customerA))
        .expect(200);
      // generateInvoiceHTML returns a raw HTML string
      const body = typeof res.body === 'string' ? res.body : res.text;
      expect(typeof body).toBe('string');
      expect(body.length).toBeGreaterThan(0);
    });

    it('customer B must NOT read customer A’s invoice HTML (IDOR/PII)', async () => {
      const inv = await makeInvoice(customerA);
      await http()
        .get(`${P}/invoices/${inv.id}/html`)
        .set(auth(customerB))
        .expect((r) => {
          if (r.status !== 403 && r.status !== 404) {
            throw new Error(`expected 403/404, got ${r.status} (HTML IDOR — PII leaked)`);
          }
        });
    });

    it('admin can read any invoice HTML', async () => {
      const inv = await makeInvoice(customerA);
      await http().get(`${P}/invoices/${inv.id}/html`).set(auth(admin)).expect(200);
    });
  });

  // ---------------- GET /invoices (role-filtered list) ----------------

  describe('GET /invoices (list)', () => {
    it('CUSTOMER sees only their own invoices', async () => {
      const own = await makeInvoice(customerA);
      await makeInvoice(customerB); // another customer's invoice

      const res = await http().get(`${P}/invoices`).set(auth(customerA)).expect(200);
      const ids = res.body.map((i: any) => i.id);
      expect(ids).toContain(own.id);
      // Must not include customerB's invoices.
      const leaked = res.body.filter((i: any) => i.userId === customerB.id);
      expect(leaked).toHaveLength(0);
    });

    it('ADMIN sees invoices across customers', async () => {
      const a = await makeInvoice(customerA);
      const b = await makeInvoice(customerB);
      const res = await http().get(`${P}/invoices`).set(auth(admin)).expect(200);
      const ids = res.body.map((i: any) => i.id);
      expect(ids).toEqual(expect.arrayContaining([a.id, b.id]));
    });
  });
});
