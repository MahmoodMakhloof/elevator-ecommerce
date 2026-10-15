import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CabinOrdersService, toCustomerCabinOrderView } from './cabin-orders.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { CommissionService } from '../commissions/commission.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinOrdersService', () => {
  let service: CabinOrdersService;
  let prisma: MockPrisma;
  const marketPricing = { quote: jest.fn() };
  const commission = { accrueCabinOrderCommission: jest.fn() };
  const assignment = { penaliseReliability: jest.fn(), startChain: jest.fn() };

  const userId = 'user-1';
  const manufacturerId = 'mfg-1';

  beforeEach(async () => {
    prisma = createMockPrisma([
      'cabinDesign',
      'cabinOrder',
      'cabinOrderAssignment',
      'systemSetting',
      'notification',
      'cabinOption',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CabinOrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: CabinMarketPricingService, useValue: marketPricing },
        { provide: CommissionService, useValue: commission },
        { provide: CabinAssignmentService, useValue: assignment },
      ],
    }).compile();
    service = module.get(CabinOrdersService);
    jest.clearAllMocks();
    // Default the FOR UPDATE lock query to succeed for the createFromDesign path.
    prisma.$queryRaw.mockResolvedValue([{ id: 'd1', status: 'DRAFT' }]);
  });

  describe('createFromDesign', () => {
    const draft = {
      id: 'd1',
      userId,
      manufacturerId,
      status: 'DRAFT',
      widthMm: 1500,
      depthMm: 1000,
      heightMm: 2000,
      doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
      selections: [{ groupId: 'g-wall', optionId: 'wall-1' }],
    };

    const quote = {
      total: 21883.75,
      platformMarkup: 533.75,
      commissionRate: 2.5,
      currency: 'EGP',
      baseAmount: 13000,
      lines: [{ optionId: 'wall-1', amount: 6000 }],
      estimatedLeadTimeDays: 14,
      dimensions: { widthMm: 1500, depthMm: 1000, heightMm: 2000 },
      doorCount: 1,
      hasFallback: true,
      chain: [
        { manufacturerId, cost: 21350, score: 0.9, attemptOrder: 1 },
        { manufacturerId: 'mfg-2', cost: 21350, score: 0.8, attemptOrder: 2 },
      ],
    };

    it('404s on cross-user submit (IDOR)', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ ...draft, userId: 'other' });
      await expect(service.createFromDesign(userId, 'd1', {})).rejects.toThrow(NotFoundException);
    });

    it('rejects submitting an already-submitted design', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ ...draft, status: 'SUBMITTED' });
      await expect(service.createFromDesign(userId, 'd1', {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('re-quotes server-side and snapshots the authoritative price (ignores any client price)', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(draft);
      marketPricing.quote.mockResolvedValue(quote);
      prisma.cabinOrder.create.mockImplementation(({ data }: any) => ({ id: 'o1', ...data }));
      prisma.cabinDesign.update.mockResolvedValue({});

      const order = await service.createFromDesign(userId, 'd1', { notes: 'hi' });
      const createData0 = () => prisma.cabinOrder.create.mock.calls[0][0].data;

      // Price comes from the SERVER quote, not the client.
      expect(order.total).toBe(21883.75);
      expect(order.status).toBe('PENDING');
      // Nobody is assigned yet, so nothing is owed to anyone.
      expect(order.manufacturerId).toBeUndefined();
      // Assignment state is internal machinery and never reaches the customer.
      expect(order.assignmentState).toBeUndefined();
      expect(createData0().assignmentState).toBe('NOT_STARTED');
      // The chain is internal assignment machinery — every factory tried, with
      // Montra's internal cost and ranking score per attempt — and is dropped
      // entirely from the customer-facing return, not merely de-identified.
      expect(order.chainSnapshot).toBeUndefined();
      // Order number now uses a random suffix to avoid count-based collisions.
      expect(order.orderNumber).toMatch(/^CAB-\d{4}-\d+-[A-Z0-9]{9}$/);

      // Row locked before the create.
      expect(prisma.$queryRaw).toHaveBeenCalledWith(
        expect.arrayContaining(['SELECT id, status FROM cabin_designs WHERE id = ', ' FOR UPDATE']),
        'd1',
      );

      // Snapshot persisted + design flipped to SUBMITTED inside the txn. The
      // persisted row keeps the full chain (manufacturer, cost, score) — only
      // the customer-facing return above hides it.
      const createData = prisma.cabinOrder.create.mock.calls[0][0].data;
      expect(createData.chainSnapshot).toEqual(quote.chain);
      expect(createData.configSnapshot.lines).toEqual(quote.lines);
      expect(createData.configSnapshot.baseAmount).toEqual(quote.baseAmount);
      // A draft with no type/load/name freezes as an unknown-load passenger lift.
      expect(createData.configSnapshot).toMatchObject({ elevatorType: 'PASSENGER', ratedLoadKg: null, name: null });
      expect(prisma.cabinDesign.update).toHaveBeenCalledWith({
        where: { id: 'd1' },
        data: { status: 'SUBMITTED', estimatedPrice: 21883.75 },
      });
    });

    it('rejects a design that flips to SUBMITTED after the row is locked', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue(draft);
      marketPricing.quote.mockResolvedValue(quote);
      // Simulate a concurrent submit winning the lock: the initial read sees DRAFT,
      // but the locked re-read inside the transaction sees SUBMITTED.
      prisma.cabinDesign.findUnique.mockResolvedValueOnce(draft).mockResolvedValueOnce({
        ...draft,
        status: 'SUBMITTED',
      });

      await expect(service.createFromDesign(userId, 'd1', {})).rejects.toThrow(BadRequestException);
      expect(prisma.cabinOrder.create).not.toHaveBeenCalled();
    });
  });

  describe('IDOR scoping on reads', () => {
    it('getMyOrder 404s for a non-owner', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ id: 'o1', userId: 'other' });
      await expect(service.getMyOrder(userId, 'o1')).rejects.toThrow(NotFoundException);
    });

    it('getManufacturerOrder 404s for a different manufacturer', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ id: 'o1', manufacturerId: 'mfg-2' });
      await expect(service.getManufacturerOrder(manufacturerId, 'o1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('getAnyOrder (admin) 404s only when missing — no ownership scoping', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ id: 'o1', manufacturerId: 'whoever' });
      expect(await service.getAnyOrder('o1')).toMatchObject({ id: 'o1' });
      prisma.cabinOrder.findUnique.mockResolvedValue(null);
      await expect(service.getAnyOrder('o1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('build spec (design control v1)', () => {
    const order = (over: Record<string, any> = {}) => ({
      id: 'o1',
      orderNumber: 'CAB-1',
      status: 'CONFIRMED',
      manufacturerId,
      manufacturerPrice: 9000,
      total: 10000,
      depositAmount: 0,
      depositStatus: 'NOT_REQUIRED',
      depositPercent: 0,
      shippingAddress: null,
      user: { name: 'Mona', phone: '0100' },
      cabinDesign: null,
      configSnapshot: {
        layout: {
          handrail: { walls: [], heightMm: 900 },
          mirror: null,
          featurePanel: null,
          skirtingMm: 100,
          walls: { BACK: { optionId: 'oak', split: null, glass: false } },
          doorFinishOptionId: 'steel',
        },
      },
      ...over,
    });

    it('resolves the frozen layout option names for a whole list in one lookup', async () => {
      prisma.cabinOrder.findMany.mockResolvedValue([order(), order({ id: 'o2' })]);
      prisma.cabinOption.findMany.mockResolvedValue([
        { id: 'oak', name: 'Oak', nameAr: 'بلوط' },
        { id: 'steel', name: 'Steel', nameAr: 'استانلس' },
      ]);
      const list = await service.listManufacturerOrders(manufacturerId);
      expect(prisma.cabinOption.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.cabinOption.findMany.mock.calls[0][0].where).toEqual({ id: { in: ['oak', 'steel'] } });
      expect(list[1].design.layout?.walls.BACK?.finish).toEqual({ id: 'oak', name: 'Oak', nameAr: 'بلوط' });
      expect(list[0].design.layout?.doorFinish).toEqual({ id: 'steel', name: 'Steel', nameAr: 'استانلس' });
    });

    it('does not query the catalog when no layout names a finish', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ configSnapshot: { layout: null } }));
      const view = await service.getManufacturerOrder(manufacturerId, 'o1');
      expect(view.design.layout).toBeNull();
      expect(prisma.cabinOption.findMany).not.toHaveBeenCalled();
    });

    const draft = {
      id: 'd1',
      userId,
      status: 'DRAFT',
      widthMm: 1500,
      depthMm: 1000,
      heightMm: 2300,
      doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
      copPlacement: { wall: 'FRONT', offsetMm: 1250 },
      selections: [{ groupId: 'g-wall', optionId: 'wall-1' }],
    };
    const layout = (over: Record<string, any>) => ({
      handrail: { walls: [], heightMm: 900 },
      mirror: null,
      featurePanel: null,
      skirtingMm: 100,
      ...over,
    });

    it('refuses to order a glass wall with the door on it', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ ...draft, layout: layout({ walls: { FRONT: { glass: true } } }) });
      await expect(service.createFromDesign(userId, 'd1', {})).rejects.toThrow(/front wall cannot be glass — it has a door/);
      expect(marketPricing.quote).not.toHaveBeenCalled();
    });

    it('refuses to order a finish that stopped being a wall finish after the draft was saved', async () => {
      prisma.cabinDesign.findUnique.mockResolvedValue({ ...draft, layout: layout({ skirtingOptionId: 'retired' }) });
      prisma.cabinOption.findMany.mockResolvedValue([]);
      await expect(service.createFromDesign(userId, 'd1', {})).rejects.toThrow(/skirting finish is not a wall finish/);
      expect(prisma.cabinOption.findMany.mock.calls[0][0].where.group).toEqual({ renderSlot: 'WALL', isActive: true });
    });
  });

  describe('updateStatus state machine', () => {
    const orderRow = (over: any = {}) => ({
      id: 'o1',
      manufacturerId,
      status: 'PENDING',
      paymentStatus: 'PENDING',
      ...over,
    });

    /** What update returns: the row the manufacturer view is built from. */
    const updatedRow = ({ data }: any) => ({
      ...orderRow(),
      orderNumber: 'CAB-1',
      userId,
      total: 20000,
      depositAmount: 8000,
      depositPercent: 0.4,
      depositStatus: 'CONFIRMED',
      manufacturerPrice: 18000,
      configSnapshot: {},
      ...data,
    });

    it('404s when the order is not the caller manufacturer’s (IDOR)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(orderRow({ manufacturerId: 'mfg-2' }));
      await expect(service.updateStatus(manufacturerId, 'o1', 'CONFIRMED' as any)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rejects an illegal transition (PENDING -> DELIVERED)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(orderRow());
      await expect(service.updateStatus(manufacturerId, 'o1', 'DELIVERED' as any)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.cabinOrder.update).not.toHaveBeenCalled();
    });

    it('rejects any transition out of a terminal state', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(orderRow({ status: 'DELIVERED' }));
      await expect(service.updateStatus(manufacturerId, 'o1', 'CANCELLED' as any)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('SHIPPED stamps shippedAt', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(orderRow({ status: 'CONFIRMED' }));
      prisma.cabinOrder.update.mockImplementation(updatedRow);
      await service.updateStatus(manufacturerId, 'o1', 'SHIPPED' as any);
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.shippedAt).toBeInstanceOf(Date);
    });

    it('CANCELLED records the reason (default when omitted)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(orderRow());
      prisma.cabinOrder.update.mockImplementation(updatedRow);
      await service.updateStatus(manufacturerId, 'o1', 'CANCELLED' as any);
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.cancellationReason).toBe(
        'Cancelled by manufacturer',
      );
      expect(commission.accrueCabinOrderCommission).not.toHaveBeenCalled();
    });

    it('a factory cancelling an accepted job always refunds the deposit and costs reliability', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(
        orderRow({ status: 'CONFIRMED', depositStatus: 'CONFIRMED', depositAmount: 8000, orderNumber: 'CAB-1', userId }),
      );
      prisma.cabinOrder.update.mockImplementation(updatedRow);
      prisma.notification.create.mockResolvedValue({});

      const view: any = await service.updateStatus(manufacturerId, 'o1', 'CANCELLED' as any, 'machine broke');

      const data = prisma.cabinOrder.update.mock.calls[0][0].data;
      expect(data).toMatchObject({
        cancelledBy: 'MANUFACTURER',
        cancellationOutcome: 'REFUND',
        cancelledFromStatus: 'CONFIRMED',
      });
      expect(assignment.penaliseReliability).toHaveBeenCalledWith(manufacturerId, 10);
      // Customer and admin both hear about it.
      const targets = prisma.notification.create.mock.calls.map((c: any) => c[0].data.userId ?? null);
      expect(targets).toContain(userId);
      expect(targets).toContain(null);
      // The manufacturer view never carries margin or chain data.
      expect(view.platformMarkup).toBeUndefined();
      expect(view.chainSnapshot).toBeUndefined();
      expect(view.total).toBeUndefined();
    });

    it('DELIVERED records the delivery and accrues commission, without asserting payment', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(
        orderRow({ status: 'SHIPPED', paymentStatus: 'PENDING' }),
      );
      prisma.cabinOrder.update.mockImplementation(updatedRow);
      commission.accrueCabinOrderCommission.mockResolvedValue({});

      await service.updateStatus(manufacturerId, 'o1', 'DELIVERED' as any);
      const data = prisma.cabinOrder.update.mock.calls[0][0].data;
      expect(data.deliveredAt).toBeInstanceOf(Date);
      // Delivery no longer claims the customer paid: the factory makes this
      // call themselves and collects the balance in cash the platform never
      // sees. DepositEscrowService.settleDeposit records PAID, when an admin
      // has actually reconciled the money.
      expect(data.paymentStatus).toBeUndefined();
      expect(commission.accrueCabinOrderCommission).toHaveBeenCalledWith('o1');
    });

    it('DELIVERED does NOT downgrade an already-paid order', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(
        orderRow({ status: 'SHIPPED', paymentStatus: 'PAID' }),
      );
      prisma.cabinOrder.update.mockImplementation(updatedRow);
      commission.accrueCabinOrderCommission.mockResolvedValue({});
      await service.updateStatus(manufacturerId, 'o1', 'DELIVERED' as any);
      // paymentStatus untouched when not PENDING
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.paymentStatus).toBeUndefined();
    });

    it('a commission accrual failure does NOT fail the status update', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(orderRow({ status: 'SHIPPED' }));
      prisma.cabinOrder.update.mockImplementation(updatedRow);
      commission.accrueCabinOrderCommission.mockRejectedValue(new Error('ledger hiccup'));
      await expect(
        service.updateStatus(manufacturerId, 'o1', 'DELIVERED' as any),
      ).resolves.toMatchObject({ id: 'o1' });
    });
  });

  describe('toCustomerCabinOrderView', () => {
    const row = () => ({
      id: 'o1',
      status: 'CONFIRMED',
      total: 10250,
      assignmentState: 'ESCALATED',
      manufacturerPrice: 9800,
      platformMarkup: 450,
      commissionRate: 2.5,
      chainSnapshot: [{ manufacturerId: 'mfg-1', cost: 10000 }],
      configSnapshot: {
        dimensions: { widthMm: 1500 },
        commissionRate: 2.5,
        baseAmount: 6000,
        hasFallback: true,
        lines: [
          { groupId: 'g-wall', groupCode: 'WALL', optionName: 'Steel', amount: 4000 },
        ],
      },
    });

    it('grosses snapshot lines up by the frozen commission and drops groupId', () => {
      const view: any = toCustomerCabinOrderView(row());
      expect(view.configSnapshot.lines).toEqual([
        { groupCode: 'WALL', optionName: 'Steel', amount: 4100 },
      ]);
      expect(view.configSnapshot.commissionRate).toBeUndefined();
      expect(view.configSnapshot.baseAmount).toBeUndefined();
    });

    it('never exposes the assignment state, chain or internal costs', () => {
      const view: any = toCustomerCabinOrderView(row());
      expect(view.assignmentState).toBeUndefined();
      expect(view.chainSnapshot).toBeUndefined();
      expect(view.manufacturerPrice).toBeUndefined();
      expect(view.platformMarkup).toBeUndefined();
      expect(view.commissionRate).toBeUndefined();
      expect(JSON.stringify(view)).not.toContain('mfg-1');
    });
  });
});
