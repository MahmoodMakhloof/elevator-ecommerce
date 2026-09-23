import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createOrder, createSubOrder } from '../helpers/fixtures';
import { InvoiceService } from '../../src/payments/invoice.service';
import { toNumber } from '../../src/common/money.util';

// The real Chromium render is verified by an out-of-band render smoke; launching
// a browser inside Jest's VM isn't supported (native dynamic import is gated
// behind --experimental-vm-modules). Mock only the PDF renderer so the route's
// HTTP contract (auth, ownership, headers, streaming) is exercised for real.
jest.mock('../../src/common/pdf.util', () => ({
  htmlToPdf: jest.fn(async () => Buffer.from('%PDF-1.4\n%mock\n')),
}));

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Client-facing invoices (src/payments/invoice.controller.ts, @Controller('invoices')).
 * Routes:
 *   GET  /invoices              JwtAuthGuard           — role-filtered list
 *   GET  /invoices/:id          JwtAuthGuard           — getInvoice (NO owner check)
 *   GET  /invoices/:id/html     JwtAuthGuard           — rendered HTML
 *   POST /invoices/:id/send     JwtAuthGuard+Roles(CUSTOMER,TRADER,ADMIN) + ownership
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
  let traderA: TestActor;
  let traderB: TestActor;

  // Helper: insert an Invoice row owned by `user`, backed by a real Order so
  // the HTML/public/send paths (which re-fetch the order + user) work.
  const makeInvoice = async (user: TestActor, overrides: Record<string, any> = {}) => {
    const order = await createOrder(prisma, {
      userId: user.id,
      total: 1140,
      paymentMethod: 'CASH_ON_DELIVERY',
    });
    const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    // VAT-inclusive: total = what the customer paid; VAT broken out of it.
    return prisma.invoice.create({
      data: {
        invoiceNumber: `INV-E2E-${n}`,
        orderId: order.id,
        userId: user.id,
        subtotal: 1000,
        vatPercentage: 14,
        vatAmount: 140,
        total: 1140,
        items: [{ name: 'Test line', quantity: 1, unitPrice: 1140, lineTotal: 1140 }],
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
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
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

    it('POST /invoices/:id/send -> 404 for a non-existent invoice', async () => {
      await http()
        .post(`${P}/invoices/${NIL}/send`)
        .set(auth(customerA))
        .expect(404);
    });
  });

  // ---------------- POST /invoices/:id/send (ownership) ----------------

  describe('POST /invoices/:id/send — ownership (IDOR fix)', () => {
    it('403: another customer cannot send (and read) someone else’s invoice', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .post(`${P}/invoices/${inv.id}/send`)
        .set(auth(customerB))
        .expect(403);
      expect(JSON.stringify(res.body)).not.toContain('Secret Client');
    });

    it('403: a trader unrelated to the invoice cannot send it', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .post(`${P}/invoices/${inv.id}/send`)
        .set(auth(traderA))
        .expect(403);
      expect(JSON.stringify(res.body)).not.toContain('Secret Client');
    });

    it('201: the order owner can send their own invoice', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .post(`${P}/invoices/${inv.id}/send`)
        .set(auth(customerA))
        .expect(201);
      expect(res.body.invoiceId).toBe(inv.id);
    });

    it('201: admin can send any invoice', async () => {
      const inv = await makeInvoice(customerA);
      await http().post(`${P}/invoices/${inv.id}/send`).set(auth(admin)).expect(201);
    });

    it('trader of the invoice’s sub-order may send it; another trader may not', async () => {
      const inv = await makeInvoice(customerA, { invoiceType: 'SUPPLIER_INTERNAL' });
      const sub = await createSubOrder(prisma, {
        orderId: inv.orderId!,
        traderId: traderA.traderProfileId!,
      });
      await prisma.invoice.update({ where: { id: inv.id }, data: { subOrderId: sub.id } });

      await http().post(`${P}/invoices/${inv.id}/send`).set(auth(traderA)).expect(201);
      await http().get(`${P}/invoices/${inv.id}`).set(auth(traderA)).expect(200);
      await http().post(`${P}/invoices/${inv.id}/send`).set(auth(traderB)).expect(403);

      // Trader list only carries their own sub-order invoices.
      const listA = await http().get(`${P}/invoices`).set(auth(traderA)).expect(200);
      expect(listA.body.map((i: any) => i.id)).toContain(inv.id);
      const listB = await http().get(`${P}/invoices`).set(auth(traderB)).expect(200);
      expect(listB.body.map((i: any) => i.id)).not.toContain(inv.id);
    });

    it('trader list excludes whole-order client invoices even when order.traderId points at them', async () => {
      const inv = await makeInvoice(customerA);
      await prisma.order.update({ where: { id: inv.orderId! }, data: { traderId: traderA.traderProfileId! } });
      const res = await http().get(`${P}/invoices`).set(auth(traderA)).expect(200);
      expect(res.body.map((i: any) => i.id)).not.toContain(inv.id);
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

  // ---------------- GET /invoices/:id/pdf ----------------

  describe('GET /invoices/:id/pdf', () => {
    it('401 without a token', async () => {
      const inv = await makeInvoice(customerA);
      await http().get(`${P}/invoices/${inv.id}/pdf`).expect(401);
    });

    it('owner downloads a real PDF (application/pdf, %PDF header)', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .get(`${P}/invoices/${inv.id}/pdf`)
        .set(auth(customerA))
        .buffer(true)
        .parse((response, cb) => {
          const chunks: Buffer[] = [];
          response.on('data', (c: Buffer) => chunks.push(c));
          response.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain('.pdf');
      const buf: Buffer = res.body;
      expect(buf.slice(0, 5).toString()).toBe('%PDF-');
    }, 60000);

    it('customer B must NOT download customer A’s PDF (IDOR/PII)', async () => {
      const inv = await makeInvoice(customerA);
      await http()
        .get(`${P}/invoices/${inv.id}/pdf`)
        .set(auth(customerB))
        .expect((r) => {
          if (r.status !== 403 && r.status !== 404) {
            throw new Error(`expected 403/404, got ${r.status} (PDF IDOR — PII leaked)`);
          }
        });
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

    it('renders the Montra brand + a reconciling VAT breakdown', async () => {
      const inv = await makeInvoice(customerA);
      const res = await http()
        .get(`${P}/invoices/${inv.id}/html`)
        .set(auth(customerA))
        .expect(200);
      const body = typeof res.body === 'string' ? res.body : res.text;
      // Branding: Montra wordmark + embedded logo gradient.
      expect(body).toContain('MONTRA');
      expect(body).toContain('montraGrad');
      // VAT shown explicitly, and net + VAT == gross total (1000 + 140 = 1140),
      // in whole pounds. Matched with the surrounding markup: a bare '140'
      // would also match inside '1,140'.
      expect(body).toContain('ضريبة القيمة المضافة');
      expect(body).toContain('<span class="v">1,000 ج.م</span>');
      expect(body).toContain('<span class="v">140 ج.م</span>');
      expect(body).toContain('<span class="v">1,140 ج.م</span>');
      expect(body).not.toContain('.00 ج.م');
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

  // ---------------- createInvoiceForOrder (auto-issue + VAT) ----------------

  describe('createInvoiceForOrder', () => {
    it('issues one invoice whose total equals order.total with VAT broken out', async () => {
      const svc = app.get(InvoiceService);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        total: 1140,
        paymentStatus: 'PENDING',
        paymentMethod: 'CASH_ON_DELIVERY',
      });

      const inv: any = await svc.createInvoiceForOrder(order.id);

      expect(toNumber(inv.total)).toBe(1140); // exactly what the customer pays
      expect(inv.vatPercentage).toBe(14);
      expect(toNumber(inv.vatAmount)).toBeCloseTo(140, 2);
      expect(toNumber(inv.subtotal)).toBeCloseTo(1000, 2);
      // Reconciles, and is unpaid until the COD order is paid.
      expect(toNumber(inv.subtotal) + toNumber(inv.vatAmount)).toBeCloseTo(
        toNumber(inv.total),
        2,
      );
      expect(inv.status).toBe('ISSUED');
      expect(inv.invoiceNumber).toMatch(/^INV-\d{4}-\d{6}$/);
    });

    it('is idempotent — a second call returns the same invoice (no duplicate)', async () => {
      const svc = app.get(InvoiceService);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        total: 500,
        paymentMethod: 'CASH_ON_DELIVERY',
      });

      const first: any = await svc.createInvoiceForOrder(order.id);
      const second: any = await svc.createInvoiceForOrder(order.id);

      expect(second.id).toBe(first.id);
      const count = await prisma.invoice.count({
        where: { orderId: order.id, invoiceType: 'CLIENT' },
      });
      expect(count).toBe(1);
    });

    it('issues as PAID when the order is already paid', async () => {
      const svc = app.get(InvoiceService);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        total: 800,
        paymentStatus: 'PAID',
        paymentMethod: 'CASH_ON_DELIVERY',
      });

      const inv: any = await svc.createInvoiceForOrder(order.id);
      expect(inv.status).toBe('PAID');
      expect(inv.paidAt).toBeTruthy();
    });
  });
});
