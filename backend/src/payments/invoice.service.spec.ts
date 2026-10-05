import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvoiceService } from './invoice.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { MailService } from '../common/mail/mail.service';
import { Prisma } from '@prisma/client';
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
    prisma = createMockPrisma(['invoice', 'traderProfile', 'order', 'subOrder']);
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
  describe('upsertShippingInvoice', () => {
    const sub = (deliveryFee: number | null, status = 'SHIPPED') => ({
      id: 'so-1',
      deliveryFee,
      status,
      order: {
        orderNumber: 'ORD-1',
        userId: 'u-1',
        shippingAddress: { street: '1 St', city: 'Cairo', governorate: 'Cairo' },
        user: { id: 'u-1', name: 'Buyer', email: 'b@x.com', phone: '0100' },
      },
    });

    it('creates an ISSUED SHIPPING invoice linked by sub-order', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(228));
      prisma.invoice.findUnique.mockResolvedValue(null);
      prisma.invoice.findFirst.mockResolvedValue(null);
      prisma.invoice.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'inv', ...data }));
      const inv: any = await service.upsertShippingInvoice('so-1');
      expect(inv).toMatchObject({ invoiceType: 'SHIPPING', subOrderId: 'so-1', orderId: null, total: 228, status: 'ISSUED' });
    });

    it('refuses when no fee is set yet', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(null));
      await expect(service.upsertShippingInvoice('so-1')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('returns the existing invoice untouched when the fee is unchanged', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(228));
      const existing = { id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'PAID' };
      prisma.invoice.findUnique.mockResolvedValue(existing);
      await expect(service.upsertShippingInvoice('so-1')).resolves.toBe(existing);
      expect(prisma.invoice.update).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });

    it('re-prices an unpaid invoice in place, guarded on ISSUED', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(300));
      prisma.invoice.findUnique.mockResolvedValue({ id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'ISSUED' });
      prisma.invoice.updateMany.mockResolvedValue({ count: 1 });
      const repriced = { id: 'inv', total: 300, status: 'ISSUED' };
      prisma.invoice.findUniqueOrThrow.mockResolvedValue(repriced);
      await expect(service.upsertShippingInvoice('so-1')).resolves.toBe(repriced);
      const { where, data } = prisma.invoice.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'inv', status: 'ISSUED' });
      expect(data.total).toBe(300);
      expect(data.subtotal + data.vatAmount).toBeCloseTo(300, 2);
      expect(prisma.invoice.update).not.toHaveBeenCalled();
    });

    it('revives a CANCELLED invoice to ISSUED at the new fee when the shipment is re-shipped', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(400, 'SHIPPED'));
      prisma.invoice.findUnique.mockResolvedValue({ id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'CANCELLED' });
      prisma.invoice.updateMany.mockResolvedValue({ count: 1 });
      const revived = { id: 'inv', total: 400, status: 'ISSUED' };
      prisma.invoice.findUniqueOrThrow.mockResolvedValue(revived);
      await expect(service.upsertShippingInvoice('so-1')).resolves.toBe(revived);
      const { where, data } = prisma.invoice.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'inv', status: 'CANCELLED' });
      expect(data).toMatchObject({ status: 'ISSUED', total: 400, paidAt: null });
    });

    it('revives a CANCELLED invoice even when the re-shipped fee equals the old one', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(228, 'SHIPPED'));
      prisma.invoice.findUnique.mockResolvedValue({ id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'CANCELLED' });
      prisma.invoice.updateMany.mockResolvedValue({ count: 1 });
      prisma.invoice.findUniqueOrThrow.mockResolvedValue({ id: 'inv', total: 228, status: 'ISSUED' });
      await service.upsertShippingInvoice('so-1');
      expect(prisma.invoice.updateMany.mock.calls[0][0].data.status).toBe('ISSUED');
    });

    it('leaves a CANCELLED invoice alone while the shipment is not on the road', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(228, 'CANCELLED'));
      const existing = { id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'CANCELLED' };
      prisma.invoice.findUnique.mockResolvedValue(existing);
      await expect(service.upsertShippingInvoice('so-1')).resolves.toBe(existing);
      expect(prisma.invoice.updateMany).not.toHaveBeenCalled();
    });

    it('refuses to re-price when the invoice was settled between the read and the write', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(300));
      prisma.invoice.findUnique.mockResolvedValue({ id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'ISSUED' });
      prisma.invoice.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.upsertShippingInvoice('so-1')).rejects.toThrow('Shipping invoice is already settled');
    });

    it('returns the invoice a concurrent call created first (P2002 on the sub-order key)', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(228));
      prisma.invoice.findUnique.mockResolvedValue(null);
      prisma.invoice.findFirst.mockResolvedValue(null);
      prisma.invoice.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: 'invoices_subOrderId_invoiceType_key' },
        }),
      );
      const theirs = { id: 'inv-theirs', invoiceType: 'SHIPPING' };
      prisma.invoice.findUniqueOrThrow.mockResolvedValue(theirs);
      await expect(service.upsertShippingInvoice('so-1')).resolves.toBe(theirs);
      expect(prisma.invoice.create).toHaveBeenCalledTimes(1);
      expect(prisma.invoice.findUniqueOrThrow).toHaveBeenCalledWith({
        where: { subOrderId_invoiceType: { subOrderId: 'so-1', invoiceType: 'SHIPPING' } },
      });
    });

    it('rethrows the collision once invoice-number retries are exhausted', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(228));
      prisma.invoice.findUnique.mockResolvedValue(null);
      prisma.invoice.findFirst.mockResolvedValue(null);
      const collision = new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: 'invoices_invoiceNumber_key' },
      });
      prisma.invoice.create.mockRejectedValue(collision);
      await expect(service.upsertShippingInvoice('so-1')).rejects.toBe(collision);
      expect(prisma.invoice.create).toHaveBeenCalledTimes(5);
      expect(prisma.invoice.findUniqueOrThrow).not.toHaveBeenCalled();
    });

    it('refuses to re-price a settled invoice', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(sub(300));
      prisma.invoice.findUnique.mockResolvedValue({ id: 'inv', invoiceNumber: 'INV-1', total: 228, status: 'PAID' });
      await expect(service.upsertShippingInvoice('so-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.invoice.update).not.toHaveBeenCalled();
    });
  });
  describe('markShippingInvoicePaid', () => {
    it('does nothing while the shipment has no fee', async () => {
      prisma.subOrder.findUnique.mockResolvedValue({ deliveryFee: null });
      await service.markShippingInvoicePaid('so-1');
      expect(prisma.invoice.updateMany).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });

    it('moves only an ISSUED invoice to PAID', async () => {
      jest.spyOn(service, 'upsertShippingInvoice').mockResolvedValue({ id: 'inv', status: 'ISSUED' } as any);
      prisma.subOrder.findUnique.mockResolvedValue({ deliveryFee: 228 });
      prisma.invoice.updateMany.mockResolvedValue({ count: 1 });
      await service.markShippingInvoicePaid('so-1');
      const { where, data } = prisma.invoice.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'inv', status: 'ISSUED' });
      expect(data.status).toBe('PAID');
      expect(data.paidAt).toBeInstanceOf(Date);
      expect(prisma.invoice.update).not.toHaveBeenCalled();
    });

    it('leaves an already PAID invoice untouched', async () => {
      jest.spyOn(service, 'upsertShippingInvoice').mockResolvedValue({ id: 'inv', status: 'PAID' } as any);
      prisma.subOrder.findUnique.mockResolvedValue({ deliveryFee: 228 });
      await service.markShippingInvoicePaid('so-1');
      expect(prisma.invoice.updateMany).not.toHaveBeenCalled();
      expect(prisma.invoice.update).not.toHaveBeenCalled();
    });
  });

  describe('cancelShippingInvoice', () => {
    it('cancels only an ISSUED shipping invoice of the sub-order', async () => {
      prisma.invoice.updateMany.mockResolvedValue({ count: 1 });
      await service.cancelShippingInvoice('so-1');
      expect(prisma.invoice.updateMany).toHaveBeenCalledWith({
        where: { subOrderId: 'so-1', invoiceType: 'SHIPPING', status: 'ISSUED' },
        data: { status: 'CANCELLED' },
      });
    });
  });
});
