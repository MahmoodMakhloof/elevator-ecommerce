import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CabinAssignmentService } from './cabin-assignment.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinAssignmentService', () => {
  let service: CabinAssignmentService;
  let prisma: MockPrisma;

  const orderId = 'cab-1';

  /** Chain frozen at placement. Customer paid 26,000 — see `order` below. */
  const CHAIN = [
    { manufacturerId: 'A', cost: 22603, score: 0.91, attemptOrder: 1 },
    { manufacturerId: 'B', cost: 23400, score: 0.84, attemptOrder: 2 },
    { manufacturerId: 'C', cost: 25000, score: 0.77, attemptOrder: 3 },
  ];

  const order = (over: Partial<any> = {}) => ({
    id: orderId,
    orderNumber: 'CAB-2026-000001',
    userId: 'user-1',
    manufacturerId: null,
    status: 'PENDING',
    total: 26000,
    manufacturerPrice: 0,
    platformMarkup: 0,
    currency: 'EGP',
    depositStatus: 'CONFIRMED',
    assignmentState: 'NOT_STARTED',
    chainSnapshot: CHAIN,
    ...over,
  });

  /** An eligible manufacturer, as the eligibility re-check sees them. */
  const eligible = (id: string, over: Partial<any> = {}) => ({
    id,
    companyName: `Manufacturer ${id}`,
    isActive: true,
    isCabinManufacturer: true,
    creditBlocked: false,
    reliabilityScore: 100,
    cabinPricingProfile: { isActive: true, maxOpenOrders: 10 },
    ...over,
  });

  const offer = (over: Partial<any> = {}) => ({
    id: 'asg-1',
    cabinOrderId: orderId,
    manufacturerId: 'A',
    quotedCost: 22603,
    score: 0.91,
    attemptOrder: 1,
    status: 'PENDING',
    timeoutAt: new Date(Date.now() + 60 * 60 * 1000),
    ...over,
  });

  beforeEach(async () => {
    prisma = createMockPrisma([
      'cabinOrder',
      'cabinOrderAssignment',
      'traderProfile',
      'notification',
      'systemSetting',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [CabinAssignmentService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CabinAssignmentService);
    jest.clearAllMocks();

    prisma.systemSetting.findUnique.mockResolvedValue(null);
    prisma.systemSetting.findMany.mockResolvedValue([]);
    prisma.cabinOrder.findUnique.mockResolvedValue(order());
    prisma.cabinOrder.update.mockImplementation(({ data }: any) => ({ ...order(), ...data }));
    prisma.cabinOrderAssignment.findMany.mockResolvedValue([]);
    prisma.cabinOrderAssignment.create.mockImplementation(({ data }: any) => ({ id: 'asg-new', ...data }));
    prisma.cabinOrderAssignment.update.mockImplementation(({ data }: any) => ({ ...offer(), ...data }));
    prisma.cabinOrderAssignment.updateMany.mockResolvedValue({ count: 1 });
    prisma.traderProfile.findMany.mockResolvedValue([eligible('A'), eligible('B'), eligible('C')]);
    prisma.traderProfile.findUnique.mockImplementation(({ where }: any) =>
      Promise.resolve(eligible(where.id)),
    );
    prisma.traderProfile.update.mockResolvedValue({});
    prisma.notification.create.mockResolvedValue({});
    prisma.$queryRaw.mockResolvedValue([{ id: orderId }]);
    prisma.cabinOrder.count.mockResolvedValue(0);
  });

  // ───────────────────────── starting the chain ─────────────────────────

  describe('startChain', () => {
    it('offers the order to the best-scored member first', async () => {
      await service.startChain(orderId);

      expect(prisma.cabinOrderAssignment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cabinOrderId: orderId,
            manufacturerId: 'A',
            attemptOrder: 1,
            status: 'PENDING',
          }),
        }),
      );
    });

    it('freezes the offered cost from the chain snapshot', async () => {
      await service.startChain(orderId);
      const { data } = prisma.cabinOrderAssignment.create.mock.calls[0][0];
      expect(Number(data.quotedCost)).toBeCloseTo(22603, 2);
    });

    it('moves the order into OFFERING', async () => {
      await service.startChain(orderId);
      expect(prisma.cabinOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ assignmentState: 'OFFERING' }) }),
      );
    });

    it('gives the manufacturer a deadline', async () => {
      const before = Date.now();
      await service.startChain(orderId);

      const { data } = prisma.cabinOrderAssignment.create.mock.calls[0][0];
      const hours = (new Date(data.timeoutAt).getTime() - before) / 3_600_000;
      expect(hours).toBeGreaterThan(23.9);
      expect(hours).toBeLessThan(24.1);
    });

    it('notifies the manufacturer that a job is waiting', async () => {
      await service.startChain(orderId);
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ traderId: 'A' }) }),
      );
      // Marked as an expiring offer so the push opens the offer screen.
      const offerNotice = prisma.notification.create.mock.calls.find((c: any) => c[0].data.traderId === 'A');
      expect(offerNotice[0].data.metadata).toMatchObject({ offer: true });
    });

    it('refuses a CANCELLED order even with a funded deposit', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ status: 'CANCELLED' }));
      await expect(service.startChain(orderId)).rejects.toThrow(BadRequestException);
      expect(prisma.cabinOrderAssignment.create).not.toHaveBeenCalled();
    });

    it('does nothing when an offer is already live', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ assignmentState: 'OFFERING' }));
      await service.startChain(orderId);
      expect(prisma.cabinOrderAssignment.create).not.toHaveBeenCalled();
    });

    it('does nothing when a manufacturer has already accepted', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(
        order({ assignmentState: 'ASSIGNED', manufacturerId: 'A' }),
      );
      await service.startChain(orderId);
      expect(prisma.cabinOrderAssignment.create).not.toHaveBeenCalled();
    });

    it('refuses to offer an order whose deposit is not settled', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ depositStatus: 'PENDING' }));
      await expect(service.startChain(orderId)).rejects.toThrow(BadRequestException);
    });

    it('escalates immediately when the frozen chain is empty', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ chainSnapshot: [] }));
      await service.startChain(orderId);
      expect(prisma.cabinOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ assignmentState: 'ESCALATED' }),
        }),
      );
    });
  });

  // ───────────────────────── acceptance ─────────────────────────

  describe('accept', () => {
    beforeEach(() => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ assignmentState: 'OFFERING' }));
      prisma.cabinOrderAssignment.findFirst.mockResolvedValue(offer());
      prisma.$queryRaw.mockResolvedValue([{ id: 'asg-1', status: 'PENDING' }]);
    });

    it('assigns the accepting manufacturer to the order', async () => {
      await service.accept('A', orderId);
      expect(prisma.cabinOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ manufacturerId: 'A', assignmentState: 'ASSIGNED' }),
        }),
      );
    });

    it('pays the manufacturer the cost frozen at placement, not a re-quote', async () => {
      await service.accept('A', orderId);
      const { data } = lastOrderUpdate(prisma);
      expect(Number(data.manufacturerPrice)).toBeCloseTo(22603, 2);
    });

    it('derives the platform markup from the locked customer price', async () => {
      await service.accept('A', orderId);
      const { data } = lastOrderUpdate(prisma);
      expect(Number(data.platformMarkup)).toBeCloseTo(26000 - 22603, 2);
    });

    it('leaves the customer price untouched', async () => {
      await service.accept('A', orderId);
      const { data } = lastOrderUpdate(prisma);
      expect(data.total).toBeUndefined();
    });

    it('confirms the order so production can start', async () => {
      await service.accept('A', orderId);
      const { data } = lastOrderUpdate(prisma);
      expect(data.status).toBe('CONFIRMED');
    });

    it('marks the offer accepted', async () => {
      await service.accept('A', orderId);
      expect(prisma.cabinOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'ACCEPTED' }) }),
      );
    });

    it('rejects a manufacturer who was never offered this order', async () => {
      prisma.cabinOrderAssignment.findFirst.mockResolvedValue(null);
      await expect(service.accept('STRANGER', orderId)).rejects.toThrow(ForbiddenException);
    });

    it('rejects an offer whose deadline has already passed', async () => {
      prisma.cabinOrderAssignment.findFirst.mockResolvedValue(
        offer({ timeoutAt: new Date(Date.now() - 1000) }),
      );
      await expect(service.accept('A', orderId)).rejects.toThrow(BadRequestException);
    });

    it('rejects a second acceptance of an offer already resolved', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'asg-1', status: 'ACCEPTED' }]);
      await expect(service.accept('A', orderId)).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── refusal ─────────────────────────

  describe('reject', () => {
    beforeEach(() => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ assignmentState: 'OFFERING' }));
      prisma.cabinOrderAssignment.findFirst.mockResolvedValue(offer());
      prisma.$queryRaw.mockResolvedValue([{ id: 'asg-1', status: 'PENDING' }]);
    });

    it('records the refusal with its reason', async () => {
      await service.reject('A', orderId, 'No stainless stock this month');
      expect(prisma.cabinOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'REJECTED',
            rejectionReason: 'No stainless stock this month',
          }),
        }),
      );
    });

    it('penalises the refusing manufacturer reliability score', async () => {
      await service.reject('A', orderId, 'busy');
      expect(prisma.traderProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'A' },
          data: expect.objectContaining({ reliabilityScore: 95 }),
        }),
      );
    });

    it('offers the job to the next member of the chain', async () => {
      prisma.cabinOrderAssignment.findMany.mockResolvedValue([offer({ status: 'REJECTED' })]);
      await service.reject('A', orderId, 'busy');
      expect(prisma.cabinOrderAssignment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ manufacturerId: 'B', attemptOrder: 2 }),
        }),
      );
    });

    it('never changes the customer price when it moves to a pricier manufacturer', async () => {
      prisma.cabinOrderAssignment.findMany.mockResolvedValue([offer({ status: 'REJECTED' })]);
      await service.reject('A', orderId, 'busy');
      for (const call of prisma.cabinOrder.update.mock.calls) {
        expect(call[0].data.total).toBeUndefined();
      }
    });

    it('skips a chain member who is no longer eligible and records why', async () => {
      prisma.cabinOrderAssignment.findMany.mockResolvedValue([offer({ status: 'REJECTED' })]);
      prisma.traderProfile.findMany.mockResolvedValue([
        eligible('B', { isActive: false }),
        eligible('C'),
      ]);

      await service.reject('A', orderId, 'busy');

      const created = prisma.cabinOrderAssignment.create.mock.calls.map((c) => c[0].data);
      expect(created).toEqual([
        expect.objectContaining({ manufacturerId: 'B', status: 'SKIPPED' }),
        expect.objectContaining({ manufacturerId: 'C', status: 'PENDING' }),
      ]);
    });

    it('escalates once every member of the chain has been through', async () => {
      prisma.cabinOrderAssignment.findMany.mockResolvedValue([
        offer({ manufacturerId: 'A', status: 'REJECTED' }),
        offer({ manufacturerId: 'B', status: 'REJECTED', attemptOrder: 2 }),
        offer({ manufacturerId: 'C', status: 'PENDING', attemptOrder: 3 }),
      ]);
      prisma.cabinOrderAssignment.findFirst.mockResolvedValue(
        offer({ manufacturerId: 'C', attemptOrder: 3 }),
      );

      await service.reject('C', orderId, 'busy');

      expect(prisma.cabinOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ assignmentState: 'ESCALATED' }),
        }),
      );
    });

    it('alerts an admin when the chain is exhausted', async () => {
      prisma.cabinOrderAssignment.findMany.mockResolvedValue([
        offer({ manufacturerId: 'A', status: 'REJECTED' }),
        offer({ manufacturerId: 'B', status: 'REJECTED', attemptOrder: 2 }),
        offer({ manufacturerId: 'C', status: 'PENDING', attemptOrder: 3 }),
      ]);
      prisma.cabinOrderAssignment.findFirst.mockResolvedValue(
        offer({ manufacturerId: 'C', attemptOrder: 3 }),
      );

      await service.reject('C', orderId, 'busy');

      const adminAlerts = prisma.notification.create.mock.calls.filter(
        (c) => c[0].data.type === 'SYSTEM_ALERT',
      );
      expect(adminAlerts.length).toBeGreaterThan(0);
    });
  });

  // ───────────────────────── admin rescue ─────────────────────────

  describe('adminAssign', () => {
    beforeEach(() => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ assignmentState: 'ESCALATED' }));
      prisma.cabinOrderAssignment.count.mockResolvedValue(3);
      prisma.cabinOrderAssignment.upsert.mockImplementation(({ create }: any) => ({
        id: 'asg-manual',
        ...create,
      }));
    });

    it('assigns the chosen manufacturer at the cost the admin approved', async () => {
      await service.adminAssign(orderId, 'B', 23400);

      const { data } = lastOrderUpdate(prisma);
      expect(data.manufacturerId).toBe('B');
      expect(Number(data.manufacturerPrice)).toBeCloseTo(23400, 2);
      expect(Number(data.platformMarkup)).toBeCloseTo(26000 - 23400, 2);
      expect(data.assignmentState).toBe('ASSIGNED');
    });

    it('reuses the existing offer row when the manufacturer was already in the chain', async () => {
      // The rescue target is normally someone who already refused or timed out,
      // and one manufacturer may hold only one assignment row per order.
      await service.adminAssign(orderId, 'A', 22603);

      expect(prisma.cabinOrderAssignment.create).not.toHaveBeenCalled();
      expect(prisma.cabinOrderAssignment.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { cabinOrderId_manufacturerId: { cabinOrderId: orderId, manufacturerId: 'A' } },
        }),
      );
    });

    it('notifies the factory it was assigned (app push opens the cabin order)', async () => {
      await service.adminAssign(orderId, 'B', 23400);
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ traderId: 'B', metadata: { cabinOrderId: orderId } }),
        }),
      );
    });

    it('records the manual assignment as accepted', async () => {
      await service.adminAssign(orderId, 'A', 22603);
      const { update } = prisma.cabinOrderAssignment.upsert.mock.calls[0][0];
      expect(update.status).toBe('ACCEPTED');
    });

    it('refuses to override an order that already has a manufacturer', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(
        order({ assignmentState: 'ASSIGNED', manufacturerId: 'A' }),
      );
      await expect(service.adminAssign(orderId, 'B', 23400)).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── cancelling an unassigned order ─────────────────────────

  describe('cancelUnassigned', () => {
    beforeEach(() => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ assignmentState: 'OFFERING' }));
    });

    it('cancels a funded order that no factory has taken yet', async () => {
      await service.cancelUnassigned(orderId, 'Customer changed their mind');

      const { data } = lastOrderUpdate(prisma);
      expect(data.status).toBe('CANCELLED');
      expect(data.cancellationReason).toBe('Customer changed their mind');
    });

    it('records that manufacturing had not started, so the deposit is refundable', async () => {
      await service.cancelUnassigned(orderId, 'no longer needed');
      const { data } = lastOrderUpdate(prisma);
      // The refund path keys off this: only PENDING earns the customer their money back.
      expect(data.cancelledFromStatus).toBe('PENDING');
    });

    it('withdraws any live offer so nobody accepts a cancelled job', async () => {
      await service.cancelUnassigned(orderId, 'no longer needed');
      expect(prisma.cabinOrderAssignment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { cabinOrderId: orderId, status: 'PENDING' },
          data: expect.objectContaining({ status: 'SKIPPED' }),
        }),
      );
    });

    it('refuses once a factory has taken the job — that is theirs to cancel', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(
        order({ assignmentState: 'ASSIGNED', manufacturerId: 'A', status: 'CONFIRMED' }),
      );
      await expect(service.cancelUnassigned(orderId, 'nope')).rejects.toThrow(BadRequestException);
    });

    it('refuses to cancel an already-cancelled order', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(order({ status: 'CANCELLED' }));
      await expect(service.cancelUnassigned(orderId, 'again')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── timeouts ─────────────────────────

  describe('handleTimeouts', () => {
    it('treats a missed deadline as a refusal and moves on', async () => {
      prisma.cabinOrderAssignment.findMany
        .mockResolvedValueOnce([offer({ timeoutAt: new Date(Date.now() - 1000) })]) // expired scan
        .mockResolvedValue([offer({ status: 'TIMEOUT' })]); // history for advance
      prisma.$queryRaw.mockResolvedValue([
        { id: 'asg-1', status: 'PENDING', timeoutAt: new Date(Date.now() - 1000) },
      ]);

      await service.handleTimeouts();

      expect(prisma.cabinOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'TIMEOUT' }) }),
      );
      expect(prisma.cabinOrderAssignment.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ manufacturerId: 'B' }) }),
      );
    });

    it('leaves an offer that is still inside its deadline alone', async () => {
      prisma.cabinOrderAssignment.findMany.mockResolvedValue([]);
      await service.handleTimeouts();
      expect(prisma.cabinOrderAssignment.update).not.toHaveBeenCalled();
    });
  });
});

/** The last cabinOrder.update call — the one carrying the assignment result. */
function lastOrderUpdate(prisma: MockPrisma) {
  const calls = prisma.cabinOrder.update.mock.calls;
  return calls[calls.length - 1][0];
}
