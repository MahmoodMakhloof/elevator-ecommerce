import { DeliveryNotesService } from './delivery-notes.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { ForbiddenException, BadRequestException } from '@nestjs/common';

/**
 * Unit coverage for DeliveryNotesService — the parts with real logic that the
 * e2e suite cannot pin down precisely: the DN-YYYY-NNNNNN numbering sequence,
 * the "one note per SubOrder" idempotency short-circuit, listDeliveryNotes
 * filter -> where mapping + pagination, and getTraderSummary aggregation.
 */
describe('DeliveryNotesService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: DeliveryNotesService;
  let subOrdersService: { updateSubOrderStatus: jest.Mock };

  beforeEach(() => {
    subOrdersService = { updateSubOrderStatus: jest.fn().mockResolvedValue({}) };
    prisma = createMockPrisma([
      'deliveryNote',
      'subOrder',
      'commissionRecord',
      'commissionLedgerEntry',
      'traderProfile',
    ]);
    service = new DeliveryNotesService(
      prisma as any,
      { checkCreditLimit: jest.fn() } as any, // CommissionService — only the post-commit credit check
      {} as any, // SettingsService — unused on these paths
      { get: jest.fn(() => subOrdersService) } as any, // ModuleRef -> SubOrdersService
    );
  });

  // ---------------- note numbering ----------------

  describe('generateDeliveryNoteNumber (via createDeliveryNote)', () => {
    const year = new Date().getFullYear();

    const subOrderWithItems = {
      id: 'so-1',
      traderId: 'trader-1',
      orderId: 'order-1',
      status: 'SHIPPED',
      subOrderItems: [
        {
          orderItem: {
            itemId: 'item-1',
            quantity: 2,
            item: { name: 'Rail', nameAr: null },
          },
        },
      ],
      order: { shippingAddress: null, user: { name: 'Cust', email: 'c@x', phone: '1' } },
      trader: { user: {} },
    };

    it('starts the sequence at 000001 for the first note of the year', async () => {
      prisma.deliveryNote.findFirst.mockResolvedValueOnce(null); // idempotency check: none exists
      prisma.deliveryNote.findFirst.mockResolvedValueOnce(null); // numbering: no prior note
      prisma.subOrder.findUnique.mockResolvedValue(subOrderWithItems);
      prisma.deliveryNote.create.mockImplementation(async ({ data }: any) => ({
        id: 'dn-1',
        ...data,
      }));

      await service.createDeliveryNote({ subOrderId: 'so-1', traderId: 'trader-1' });

      const created = prisma.deliveryNote.create.mock.calls[0][0].data;
      expect(created.deliveryNoteNumber).toBe(`DN-${year}-000001`);
    });

    it('increments from the last note of the year', async () => {
      prisma.deliveryNote.findFirst.mockResolvedValueOnce(null); // idempotency check
      prisma.deliveryNote.findFirst.mockResolvedValueOnce({
        deliveryNoteNumber: `DN-${year}-000041`,
      });
      prisma.subOrder.findUnique.mockResolvedValue(subOrderWithItems);
      prisma.deliveryNote.create.mockImplementation(async ({ data }: any) => ({
        id: 'dn-2',
        ...data,
      }));

      await service.createDeliveryNote({ subOrderId: 'so-1', traderId: 'trader-1' });

      const created = prisma.deliveryNote.create.mock.calls[0][0].data;
      expect(created.deliveryNoteNumber).toBe(`DN-${year}-000042`);
    });
  });

  // ---------------- idempotency ----------------

  describe('createDeliveryNote idempotency', () => {
    it('returns the existing note without creating a second one', async () => {
      const existing = { id: 'dn-existing', subOrderId: 'so-1' };
      prisma.deliveryNote.findFirst.mockResolvedValue(existing);

      const result = await service.createDeliveryNote({
        subOrderId: 'so-1',
        traderId: 'trader-1',
      });

      expect(result).toBe(existing);
      expect(prisma.deliveryNote.create).not.toHaveBeenCalled();
      expect(prisma.subOrder.findUnique).not.toHaveBeenCalled();
    });
  });

  // ---------------- listDeliveryNotes ----------------

  describe('listDeliveryNotes', () => {
    beforeEach(() => {
      prisma.deliveryNote.findMany.mockResolvedValue([{ id: 'dn-1' }, { id: 'dn-2' }]);
      prisma.deliveryNote.count.mockResolvedValue(2);
    });

    it('maps traderId -> deliveredBy and status into the where clause; defaults pagination', async () => {
      const res = await service.listDeliveryNotes({
        status: 'CONFIRMED' as any,
        traderId: 'trader-9',
      });

      const findArgs = prisma.deliveryNote.findMany.mock.calls[0][0];
      expect(findArgs.where).toEqual({
        status: 'CONFIRMED',
        deliveredBy: 'trader-9',
      });
      // Defaults: page 1, limit 20
      expect(findArgs.skip).toBe(0);
      expect(findArgs.take).toBe(20);
      expect(res.pagination).toEqual({ total: 2, page: 1, limit: 20, totalPages: 1 });
    });

    it('builds a deliveredAt range from startDate/endDate and computes skip from the page', async () => {
      const start = new Date('2026-01-01');
      const end = new Date('2026-02-01');
      await service.listDeliveryNotes({ startDate: start, endDate: end, page: 3, limit: 10 });

      const findArgs = prisma.deliveryNote.findMany.mock.calls[0][0];
      expect(findArgs.where.deliveredAt).toEqual({ gte: start, lte: end });
      expect(findArgs.skip).toBe(20); // (3 - 1) * 10
      expect(findArgs.take).toBe(10);
    });

    it('totalPages is ceil(total / limit)', async () => {
      prisma.deliveryNote.count.mockResolvedValue(25);
      const res = await service.listDeliveryNotes({ limit: 10 });
      expect(res.pagination.totalPages).toBe(3); // ceil(25/10)
    });
  });

  // ---------------- getTraderSummary ----------------

  describe('getTraderSummary', () => {
    it('aggregates per-status counts and sums commission over CONFIRMED notes', async () => {
      // count() is called four times in order: total, pending, confirmed, rejected.
      prisma.deliveryNote.count
        .mockResolvedValueOnce(10) // total
        .mockResolvedValueOnce(3) // pending
        .mockResolvedValueOnce(6) // confirmed
        .mockResolvedValueOnce(1); // rejected
      // Then the CONFIRMED notes are fetched to sum commission margins.
      prisma.deliveryNote.findMany.mockResolvedValue([
        { commissionRecord: { margin: 100 } },
        { commissionRecord: { margin: 250 } },
        { commissionRecord: null }, // contributes 0
      ]);

      const res = await service.getTraderSummary('trader-1');

      expect(res.traderId).toBe('trader-1');
      expect(res.summary).toEqual({
        total: 10,
        pending: 3,
        confirmed: 6,
        rejected: 1,
        totalCommission: 350,
      });
      // Every count is scoped to this trader via deliveredBy.
      for (const call of prisma.deliveryNote.count.mock.calls) {
        expect(call[0].where).toEqual(
          expect.objectContaining({ deliveredBy: 'trader-1' }),
        );
      }
    });

    it('applies a deliveredAt date range to every count and the commission fetch', async () => {
      prisma.deliveryNote.count.mockResolvedValue(0);
      prisma.deliveryNote.findMany.mockResolvedValue([]);
      const start = new Date('2026-03-01');
      const end = new Date('2026-03-31');

      await service.getTraderSummary('trader-1', start, end);

      for (const call of prisma.deliveryNote.count.mock.calls) {
        expect(call[0].where.deliveredAt).toEqual({ gte: start, lte: end });
      }
      const findWhere = prisma.deliveryNote.findMany.mock.calls[0][0].where;
      expect(findWhere.deliveredAt).toEqual({ gte: start, lte: end });
    });
  });

  // ---------------- confirmDelivery transaction shape ----------------

  describe('confirmDelivery', () => {
    it('rejects re-confirming an already CONFIRMED note before opening a transaction', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'CONFIRMED',
        subOrderId: 'so-1',
        subOrder: { trader: {} },
      });

      await expect(
        service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-1', role: 'ADMIN' }),
      ).rejects.toThrow(/already confirmed/i);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects confirming a REJECTED note', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'REJECTED',
        subOrderId: 'so-1',
        subOrder: { trader: {} },
      });

      await expect(
        service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-1', role: 'ADMIN' }),
      ).rejects.toThrow(/rejected/i);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a TRADER who did not deliver and is not assigned to the SubOrder', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'PENDING',
        subOrderId: 'so-1',
        deliveredBy: 'trader-1',
        subOrder: { trader: { id: 'trader-1' }, order: { userId: 'customer-1' } },
      });
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-2' });

      await expect(
        service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-trader-2', role: 'TRADER' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a CUSTOMER who does not own the underlying order', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'PENDING',
        subOrderId: 'so-1',
        deliveredBy: 'trader-1',
        subOrder: { trader: { id: 'trader-1' }, order: { userId: 'customer-1' } },
      });

      await expect(
        service.confirmDelivery('dn-1', 'CLIENT_ACK' as any, { id: 'customer-2', role: 'CUSTOMER' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('throws when the SubOrder is CANCELLED inside the transaction', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'PENDING',
        subOrderId: 'so-1',
        deliveredBy: 'trader-1',
        subOrder: { id: 'so-1', trader: { id: 'trader-1' }, order: { userId: 'customer-1' } },
      });
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-1' });
      prisma.subOrder.findUnique.mockResolvedValueOnce({ status: 'CANCELLED' });

      await expect(
        service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-trader-1', role: 'TRADER' }),
      ).rejects.toThrow(/Cannot confirm delivery.*CANCELLED/i);
    });

    it('refuses to confirm a note of an archived project order (no sub-order)', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'PENDING',
        subOrderId: null,
        projectOrderId: 'po-1',
        deliveredBy: 'trader-1',
      });
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-1' });

      await expect(
        service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-trader-1', role: 'TRADER' }),
      ).rejects.toThrow(/archived project order/i);
    });

    it('remains idempotent for an authorized customer on an already CONFIRMED note', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'CONFIRMED',
        confirmationType: 'CLIENT_ACK',
        subOrderId: 'so-1',
        deliveredBy: 'trader-1',
        subOrder: { trader: { id: 'trader-1' }, order: { userId: 'customer-1' } },
      });

      await expect(
        service.confirmDelivery('dn-1', 'CLIENT_ACK' as any, { id: 'customer-1', role: 'CUSTOMER' }),
      ).rejects.toThrow(/already confirmed/i);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('records the customer acknowledgement on a note the supplier already confirmed', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'CONFIRMED',
        confirmationType: 'VENDOR_CLICK',
        subOrderId: 'so-1',
        deliveredBy: 'trader-1',
        subOrder: { trader: { id: 'trader-1' }, order: { userId: 'customer-1' } },
      });
      prisma.deliveryNote.update.mockResolvedValue({ id: 'dn-1', confirmationType: 'CLIENT_ACK' });

      const res = await service.confirmDelivery('dn-1', 'CLIENT_ACK' as any, {
        id: 'customer-1',
        role: 'CUSTOMER',
      });

      expect(prisma.deliveryNote.update).toHaveBeenCalledWith({
        where: { id: 'dn-1' },
        data: { confirmationType: 'CLIENT_ACK' },
      });
      expect(res.commissionRecord).toBeNull();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuses to confirm a note whose SubOrder is not out for delivery (ASSIGNED)', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        status: 'PENDING',
        subOrderId: 'so-1',
        deliveredBy: 'trader-1',
        subOrder: { id: 'so-1', trader: { id: 'trader-1' }, order: { userId: 'customer-1' } },
      });
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-1', userId: 'user-trader-1' });
      prisma.subOrder.findUnique.mockResolvedValueOnce({ status: 'ASSIGNED', traderId: 'trader-1' });

      await expect(
        service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-trader-1', role: 'TRADER' }),
      ).rejects.toThrow(/must be SHIPPED/i);
      expect(subOrdersService.updateSubOrderStatus).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('confirms a SubOrder note: one transaction, links the existing commission, no duplicate accrual', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        deliveryNoteNumber: 'DN-2026-000001',
        status: 'PENDING',
        subOrderId: 'so-1',
        projectOrderId: null,
        notes: null,
        subOrder: { id: 'so-1', trader: {} },
      });
      prisma.deliveryNote.update.mockResolvedValue({ id: 'dn-1', status: 'CONFIRMED' });
      prisma.subOrder.findUnique
        .mockResolvedValueOnce({ status: 'SHIPPED', traderId: 'trader-1' })
        .mockResolvedValueOnce({ status: 'DELIVERED' });
      // A commission already exists -> takes the link/backfill branch, never accrues.
      prisma.commissionRecord.findFirst.mockResolvedValue({
        id: 'cr-1',
        traderId: 'trader-1',
        margin: 300,
      });
      // ACCRUED ledger entry already present -> no backfill write.
      prisma.commissionLedgerEntry.findFirst.mockResolvedValue({ id: 'le-1' });

      const result = await service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'user-1', role: 'ADMIN' });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.commissionRecord.create).not.toHaveBeenCalled();
      expect(prisma.commissionLedgerEntry.create).not.toHaveBeenCalled();
      // SubOrder note -> delivered through the sub-orders delivery path, never
      // by a raw status flip.
      expect(subOrdersService.updateSubOrderStatus).toHaveBeenCalledWith(
        'so-1',
        'trader-1',
        'DELIVERED',
        'user-1',
      );
      expect(prisma.subOrder.update).not.toHaveBeenCalled();
      expect(result.commissionRecord.id).toBe('cr-1');
    });

    it('a team member confirming for the business: access as the owner, confirmedBy = the member', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue({
        id: 'dn-1',
        deliveryNoteNumber: 'DN-2026-000001',
        status: 'PENDING',
        subOrderId: 'so-1',
        projectOrderId: null,
        deliveredBy: 'trader-1',
        notes: null,
        subOrder: { id: 'so-1', trader: { id: 'trader-1' } },
      });
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 'trader-1' });
      prisma.deliveryNote.update.mockResolvedValue({ id: 'dn-1', status: 'CONFIRMED' });
      prisma.subOrder.findUnique
        .mockResolvedValueOnce({ status: 'SHIPPED', traderId: 'trader-1' })
        .mockResolvedValueOnce({ status: 'DELIVERED' });
      prisma.commissionRecord.findFirst.mockResolvedValue({ id: 'cr-1', traderId: 'trader-1', margin: 300 });
      prisma.commissionLedgerEntry.findFirst.mockResolvedValue({ id: 'le-1' });

      await service.confirmDelivery('dn-1', 'VENDOR_CLICK' as any, { id: 'owner-1', role: 'TRADER', actorId: 'member-1' });

      // Access is checked for the business owner...
      expect(prisma.traderProfile.findUnique).toHaveBeenCalledWith({ where: { userId: 'owner-1' }, select: { id: true } });
      // ...but the history records who really confirmed.
      expect(subOrdersService.updateSubOrderStatus).toHaveBeenCalledWith('so-1', 'trader-1', 'DELIVERED', 'member-1');
      expect(prisma.deliveryNote.update.mock.calls[0][0].data.confirmedBy).toBe('member-1');
    });
  });

  // ---------------- supplier-facing money on the delivery note ----------------

  describe('toTraderDeliveryNoteView', () => {
    it('a delivered+PAID bank-transfer DEPOSIT order still shows the balance to collect', () => {
      // Real Prisma shape: getDeliveryNote loads the order via a plain
      // `include` (no narrow select), so every Order scalar — including
      // depositPercent — is present, exactly like this fixture.
      const note = {
        id: 'dn-1',
        customerDetails: { name: 'Buyer', email: 'buyer@x.com', phone: '010' },
        subOrder: {
          id: 'so-1',
          orderId: 'o-1',
          traderId: 'trader-1',
          status: 'DELIVERED',
          internalPrice: 500,
          shippingCost: 50,
          total: 550,
          assignedAt: null,
          shippedAt: null,
          deliveredAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          order: {
            id: 'o-1',
            orderNumber: 'ORD-1',
            status: 'DELIVERED',
            total: 1000,
            paymentMethod: 'BANK_TRANSFER',
            paymentStatus: 'PAID', // delivery already flipped this to PAID
            depositStatus: 'CONFIRMED',
            depositAmount: 250,
            depositPercent: 0.25, // a 25% deposit, not a full prepayment
            notes: null,
            shippingAddress: null,
            createdAt: new Date(),
            user: { name: 'Buyer', phone: '010' },
          },
          trader: { id: 'trader-1', companyName: 'Acme' },
        },
      };

      const view = service.toTraderDeliveryNoteView(note);

      // Before this fix, an order without depositPercent selected (or with it
      // silently optional) read as fully prepaid once PAID: the courier would
      // have been told to collect 0 instead of the 450 EGP balance actually
      // owed — total(600) minus the 150 deposit share allocated to this
      // sub-order (25% x 600).
      expect(view.subOrder.supplierView).toEqual({
        amountOwedToSupplier: 500,
        amountToCollectFromCustomer: 450,
        depositHeldByPlatform: 150,
        deliveryFee: 0,
      });
    });
  });

  // ---------------- customer view / print templates ----------------

  describe('customer delivery-note view', () => {
    it('drops supplier identity, confirmer, supplier notes, commission and cost fields', () => {
      const view: any = service.toCustomerDeliveryNoteView({
        id: 'dn-1',
        deliveredBy: 'trader-1',
        confirmedBy: 'trader-user-1',
        notes: 'customer was rude',
        commissionRecordId: 'cr-1',
        commissionRecord: { id: 'cr-1', margin: 300 },
        vendor: { companyName: 'Supplier Co' },
        subOrder: {
          traderId: 'trader-1',
          internalPrice: 800,
          adminMargin: 200,
          trader: { user: { email: 's@x.com' } },
          assignmentHistory: [{ trader: { companyName: 'Other Co' } }],
          order: { internalSupplierPrice: 800, adminMargin: 200, user: { name: 'Cust' } },
        },
      });
      const json = JSON.stringify(view);
      for (const key of [
        'deliveredBy', 'confirmedBy', 'notes', 'commissionRecord', 'commissionRecordId', 'vendor',
        'traderId', 'trader', 'internalPrice', 'adminMargin', 'internalSupplierPrice', 'assignmentHistory',
      ]) {
        expect(json).not.toContain(`"${key}"`);
      }
      expect(view.subOrder.order.user.name).toBe('Cust');
    });
  });

  describe('generateDeliveryNoteHTML', () => {
    const note = (overrides: Record<string, any> = {}) => ({
      id: 'dn-1',
      deliveryNoteNumber: 'DN-2026-000001',
      status: 'PENDING',
      subOrderId: 'so-1',
      projectOrderId: null,
      createdAt: new Date(),
      items: [{ itemName: 'Rail', quantity: 1 }],
      customerDetails: { name: 'Cust', phone: '0100', email: 'cust@x.com' },
      notes: '<img src=x onerror=alert(1)>',
      subOrder: {
        trader: { companyName: 'Supplier Co', user: { name: 'S', email: 's@x.com' } },
        order: { orderNumber: 'ORD-1', user: { name: 'Cust', email: 'cust@x.com' } },
      },
      ...overrides,
    });

    const build = (companyName = 'Montra <b>Lift</b>') =>
      new DeliveryNotesService(
        prisma as any,
        {} as any,
        {
          getCompanyInfo: jest.fn().mockResolvedValue({
            name: companyName,
            phone: '<i>1</i>',
            email: 'a@b.c',
            address: '<script>x</script>',
          }),
        } as any,
        { get: jest.fn() } as any,
      );

    it('escapes company info and supplier notes, and pins JsBarcode with SRI', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue(note());
      const html = await build().generateDeliveryNoteHTML('dn-1', 'INTERNAL');
      expect(html).not.toContain('<img src=x');
      expect(html).toContain('&lt;img src=x');
      expect(html).not.toContain('Montra <b>Lift</b>');
      expect(html).not.toContain('<script>x</script>');
      expect(html).toMatch(/JsBarcode\.all\.min\.js" integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"/);
    });

    it('keeps the customer email off the internal (supplier) copy', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue(note());
      const html = await build().generateDeliveryNoteHTML('dn-1', 'INTERNAL');
      expect(html).not.toContain('cust@x.com');
    });

    it('keeps supplier notes off the customer copy', async () => {
      prisma.deliveryNote.findUnique.mockResolvedValue(note({ notes: 'supplier-only remark' }));
      const html = await build().generateDeliveryNoteHTML('dn-1', 'CUSTOMER');
      expect(html).not.toContain('supplier-only remark');
    });
  });
});
