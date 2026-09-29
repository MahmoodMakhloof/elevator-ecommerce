import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvoiceService } from './invoice.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { MailService } from '../common/mail/mail.service';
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
        {
          provide: MailService,
          useValue: {
            isConfigured: true,
            send: jest.fn().mockResolvedValue({ sent: true }),
          },
        },
        {
          provide: SettingsService,
          useValue: {
            getCompanyInfo: jest.fn().mockResolvedValue({
              name: 'Montra',
              tagline: 'سوق قطع غيار وتجهيزات المصاعد',
              logo: '',
              phone: '+20 100 000 0000',
              email: 'support@montralift.com',
              website: 'montralift.com',
              address: 'القاهرة، جمهورية مصر العربية',
            }),
          },
        },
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

    // FIXED: getInvoice now accepts a caller {userId, role} and rejects a
    // non-owner non-admin with ForbiddenException (was an IDOR + PII leak).
    it('rejects a caller who does not own the invoice (IDOR/PII)', async () => {
      const inv = { id: 'inv-1', userId: 'owner', user: { email: 'a@x.io' } };
      prisma.invoice.findUnique.mockResolvedValue(inv);
      await expect(
        service.getInvoice('inv-1', { userId: 'attacker', role: 'CUSTOMER' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('allows the owner and an ADMIN to read the invoice', async () => {
      const inv = { id: 'inv-1', userId: 'owner', user: { email: 'a@x.io' } };
      prisma.invoice.findUnique.mockResolvedValue(inv);
      await expect(
        service.getInvoice('inv-1', { userId: 'owner', role: 'CUSTOMER' }),
      ).resolves.toEqual(inv);
      await expect(
        service.getInvoice('inv-1', { userId: 'someone-else', role: 'ADMIN' }),
      ).resolves.toBe(inv);
    });
  });

  describe('getInvoice — customer-safe payload', () => {
    const inv = () => ({
      id: 'inv-1',
      userId: 'owner',
      subOrder: { traderId: 'tr-1' },
      order: {
        userId: 'owner',
        traderId: 'tr-1',
        internalSupplierPrice: 80,
        adminMargin: 20,
        orderItems: [
          {
            id: 'oi-1',
            price: 100,
            internalSupplierPrice: 80,
            adminMargin: 20,
            reservedSupplierId: 'sup-1',
            item: { id: 'it-1', name: 'Rope' },
          },
        ],
      },
    });

    it('strips supplier identity and internal costs for the owning customer', async () => {
      prisma.invoice.findUnique.mockResolvedValue(inv());
      const res: any = await service.getInvoice('inv-1', {
        userId: 'owner',
        role: 'CUSTOMER',
      });
      const json = JSON.stringify(res);
      for (const key of [
        'traderId',
        'internalSupplierPrice',
        'adminMargin',
        'reservedSupplierId',
      ]) {
        expect(json).not.toContain(key);
      }
      expect(res.order.orderItems[0].price).toBe(100);
    });

    it('keeps the internal fields for an ADMIN', async () => {
      prisma.invoice.findUnique.mockResolvedValue(inv());
      const res: any = await service.getInvoice('inv-1', {
        userId: 'a',
        role: 'ADMIN',
      });
      expect(res.order.orderItems[0].adminMargin).toBe(20);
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

    it('TRADER is scoped to invoices of their own sub-orders (never whole-order client invoices)', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-99' });
      await service.listInvoices('trader-user', 'TRADER');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { subOrder: { traderId: 'trader-99' } } }),
      );
    });

    it('ADMIN sees all invoices (empty where)', async () => {
      await service.listInvoices('admin-1', 'ADMIN');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });

    // FIXED: a TRADER with no TraderProfile (and any unknown/missing role) now
    // default-denies — listInvoices returns [] without a match-all query, so it
    // can never leak every invoice.
    it('a TRADER without a profile must NOT see every invoice (default-deny)', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      const result = await service.listInvoices('orphan-trader', 'TRADER');
      expect(result).toEqual([]);
      // Never falls through to an empty (match-all) where.
      expect(prisma.invoice.findMany).not.toHaveBeenCalled();
    });

    it('an unknown/missing role default-denies (returns nothing, no match-all query)', async () => {
      const result = await service.listInvoices('whoever', 'MYSTERY' as any);
      expect(result).toEqual([]);
      expect(prisma.invoice.findMany).not.toHaveBeenCalled();
    });
  });
});
