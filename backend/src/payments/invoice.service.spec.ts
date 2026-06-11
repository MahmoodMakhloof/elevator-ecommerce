import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvoiceService } from './invoice.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for the client-facing InvoiceService (src/payments).
 *
 * EXTRA-DEPTH (known-open hardening item): getInvoice(id) performs NO ownership
 * check — it looks up purely by id and returns the full row (with the related
 * user's name/email/phone). The controller GET /invoices/:id is guarded only by
 * JwtAuthGuard. That is a horizontal-access (IDOR) + PII leak. We assert the
 * CURRENT behaviour (so the leak is documented and pinned) AND add a skipped
 * test asserting the CORRECT behaviour. The full HTTP-level IDOR is exercised in
 * test/e2e/invoice.e2e-spec.ts.
 */
describe('InvoiceService', () => {
  let service: InvoiceService;
  let prisma: MockPrisma;

  beforeEach(async () => {
    prisma = createMockPrisma(['invoice', 'traderProfile', 'order']);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoiceService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: jest.fn() } },
      ],
    }).compile();
    service = module.get(InvoiceService);
  });

  describe('getInvoice', () => {
    it('throws NotFound when the invoice does not exist', async () => {
      prisma.invoice.findUnique.mockResolvedValue(null);
      await expect(service.getInvoice('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('returns the invoice by id', async () => {
      const inv = { id: 'inv-1', userId: 'owner', total: 100 };
      prisma.invoice.findUnique.mockResolvedValue(inv);
      await expect(service.getInvoice('inv-1')).resolves.toBe(inv);
    });

    // BUG: src/payments/invoice.service.ts:108-144 — getInvoice does NO
    // ownership/role check; the controller route GET /invoices/:id has only
    // JwtAuthGuard. Any authenticated user (and, via /invoices/public/:id, any
    // unauthenticated caller) who knows an invoice id reads another customer's
    // full invoice incl. user name/email/phone (IDOR + PII leak). Correct
    // behaviour: getInvoice must take the caller identity and reject a
    // non-owner / non-admin. Enable once the service enforces ownership.
    it.skip('BUG: rejects a caller who does not own the invoice (IDOR/PII)', async () => {
      const inv = { id: 'inv-1', userId: 'owner', user: { email: 'a@x.io' } };
      prisma.invoice.findUnique.mockResolvedValue(inv);
      // Intended signature once fixed, e.g. getInvoice(id, callerId, role).
      await expect(
        (service as any).getInvoice('inv-1', 'attacker', 'CUSTOMER'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('listInvoices — role-based filtering', () => {
    beforeEach(() => {
      prisma.invoice.findMany.mockResolvedValue([]);
    });

    it('CUSTOMER is scoped to their own userId', async () => {
      await service.listInvoices('cust-1', 'CUSTOMER');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'cust-1' } }),
      );
    });

    it('TRADER is scoped to invoices on their own orders', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-99' });
      await service.listInvoices('trader-user', 'TRADER');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { order: { traderId: 'trader-99' } } }),
      );
    });

    it('ADMIN sees all invoices (empty where)', async () => {
      await service.listInvoices('admin-1', 'ADMIN');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });

    // BUG: src/payments/invoice.service.ts:419-433 — a TRADER with no
    // TraderProfile, and ANY unrecognised role, fall through to an empty
    // `where` and therefore receive EVERY invoice in the system. The controller
    // passes req.user.role unvalidated. Correct behaviour: an unknown/role-less
    // caller must be scoped to nothing (or rejected), never to all invoices.
    it.skip('BUG: a TRADER without a profile must NOT see every invoice', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await service.listInvoices('orphan-trader', 'TRADER');
      // Correct: scoped to nothing, not an empty (match-all) where.
      expect(prisma.invoice.findMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
  });
});
