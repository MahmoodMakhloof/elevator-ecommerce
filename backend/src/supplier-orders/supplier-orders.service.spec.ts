import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { SupplierOrdersService } from './supplier-orders.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for SupplierOrdersService — the trader-facing assignment
 * actions. The interesting logic lives in the legacy orderAssignment path
 * (acceptOrder / rejectOrder): ownership, status guards, the order-status
 * roll-up, and the rejection -> auto-reassignment trigger (which must only
 * re-offer to eligible suppliers via SupplierAssignService.assignSupplier).
 * The SubOrder accept/reject wrappers are pure delegation, so we only assert
 * the trader-profile guard there.
 */
describe('SupplierOrdersService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let notifications: { create: jest.Mock };
  let supplierAssign: { assignSupplier: jest.Mock };
  let subOrders: { acceptSubOrder: jest.Mock; rejectSubOrder: jest.Mock };
  let service: SupplierOrdersService;

  const TRADER = { id: 'trader-1', userId: 'user-1' };

  beforeEach(() => {
    prisma = createMockPrisma([
      'traderProfile',
      'orderAssignment',
      'order',
      'orderItem',
      'supplierListing',
      'systemSetting',
      'user',
    ]);
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    supplierAssign = { assignSupplier: jest.fn() };
    subOrders = {
      acceptSubOrder: jest.fn().mockResolvedValue(undefined),
      rejectSubOrder: jest.fn().mockResolvedValue(undefined),
    };
    service = new SupplierOrdersService(
      prisma as any,
      notifications as any,
      supplierAssign as any,
      subOrders as any,
    );
  });

  // ---------------- SubOrder wrappers (delegation + guard) ----------------

  describe('acceptSubOrder / rejectSubOrder', () => {
    it('throws NotFoundException when the user has no trader profile', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.acceptSubOrder('so-1', 'user-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(subOrders.acceptSubOrder).not.toHaveBeenCalled();
    });

    it('delegates to SubOrdersService with the resolved trader id', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(TRADER);
      await service.rejectSubOrder('so-1', 'user-1', 'out of stock');
      expect(subOrders.rejectSubOrder).toHaveBeenCalledWith(
        'so-1',
        TRADER.id,
        'out of stock',
      );
    });
  });

  // ---------------- acceptOrder (legacy orderAssignment) ----------------

  describe('acceptOrder', () => {
    const makeAssignment = (overrides: Record<string, any> = {}) => ({
      id: 'asg-1',
      supplierId: TRADER.id,
      orderId: 'order-1',
      itemId: 'item-1',
      status: 'PENDING',
      timeoutAt: new Date(Date.now() + 60_000),
      order: {
        id: 'order-1',
        userId: 'cust-1',
        orderNumber: 'ORD-1',
        orderItems: [{ itemId: 'item-1', quantity: 2 }],
      },
      item: { id: 'item-1' },
      ...overrides,
    });

    beforeEach(() => {
      prisma.traderProfile.findUnique.mockResolvedValue(TRADER);
    });

    it('404 when the assignment does not exist', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(null);
      await expect(service.acceptOrder('asg-x', 'user-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('403 when the assignment belongs to a different supplier', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(
        makeAssignment({ supplierId: 'other-trader' }),
      );
      await expect(service.acceptOrder('asg-1', 'user-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('400 when the assignment is not PENDING', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(
        makeAssignment({ status: 'ACCEPTED' }),
      );
      await expect(service.acceptOrder('asg-1', 'user-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('400 when the assignment has timed out', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(
        makeAssignment({ timeoutAt: new Date(Date.now() - 60_000) }),
      );
      await expect(service.acceptOrder('asg-1', 'user-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('accepts: marks the assignment ACCEPTED, moves order to PROCESSING, decrements stock', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(makeAssignment());
      // After update, the roll-up reads all assignments for the order.
      prisma.orderAssignment.findMany.mockResolvedValue([
        { id: 'asg-1', supplierId: TRADER.id, status: 'ACCEPTED' },
      ]);

      const result = await service.acceptOrder('asg-1', 'user-1');

      expect(prisma.orderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'asg-1' },
          data: expect.objectContaining({ status: 'ACCEPTED' }),
        }),
      );
      expect(prisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'order-1' },
          data: expect.objectContaining({
            status: 'PROCESSING',
            traderId: TRADER.id,
          }),
        }),
      );
      // Stock decremented by the order item quantity (2), guarded against races.
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { itemId: 'item-1', supplierId: TRADER.id, stock: { gte: 2 } },
          data: { reservedStock: { decrement: 2 }, stock: { decrement: 2 } },
        }),
      );
      expect(result.orderId).toBe('order-1');
    });
  });

  // ---------------- rejectOrder (legacy orderAssignment + reassignment) ----------------

  describe('rejectOrder', () => {
    const makeAssignment = (overrides: Record<string, any> = {}) => ({
      id: 'asg-1',
      supplierId: TRADER.id,
      orderId: 'order-1',
      itemId: 'item-1',
      status: 'PENDING',
      order: { id: 'order-1', orderNumber: 'ORD-1' },
      item: { id: 'item-1' },
      ...overrides,
    });

    beforeEach(() => {
      prisma.traderProfile.findUnique.mockResolvedValue(TRADER);
      prisma.orderItem.findFirst.mockResolvedValue({ id: 'oi-1', quantity: 2 });
    });

    it('403 when the assignment belongs to another supplier', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(
        makeAssignment({ supplierId: 'other-trader' }),
      );
      await expect(service.rejectOrder('asg-1', 'user-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('400 when the assignment was already REJECTED', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(
        makeAssignment({ status: 'REJECTED' }),
      );
      await expect(service.rejectOrder('asg-1', 'user-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('automatic mode: re-offers to the next supplier, excluding everyone already tried', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(makeAssignment());
      // automatic assignment mode
      prisma.systemSetting.findUnique.mockResolvedValue({
        key: 'order_assignment_mode',
        value: 'automatic',
      });
      // All attempts so far for this order+item (used to build the exclude list)
      prisma.orderAssignment.findMany.mockResolvedValue([
        { supplierId: TRADER.id, attemptOrder: 1 },
      ]);
      supplierAssign.assignSupplier.mockResolvedValue({
        supplierId: 'trader-2',
        internalSupplierPrice: 80,
      });

      const result = await service.rejectOrder('asg-1', 'user-1', 'no stock');

      expect(prisma.orderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'asg-1' },
          data: expect.objectContaining({ status: 'REJECTED' }),
        }),
      );
      // The next-supplier search must exclude the rejecting trader and bump attemptOrder.
      expect(supplierAssign.assignSupplier).toHaveBeenCalledWith(
        'item-1',
        2,
        'order-1',
        expect.objectContaining({
          excludeSupplierIds: [TRADER.id],
          attemptOrder: 2,
        }),
      );
      expect(result.message).toMatch(/Next best supplier/);
    });

    it('manual mode: does not auto-reassign, notifies every admin instead', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(makeAssignment());
      prisma.systemSetting.findUnique.mockResolvedValue({
        key: 'order_assignment_mode',
        value: 'manual',
      });
      prisma.user.findMany.mockResolvedValue([
        { id: 'admin-1' },
        { id: 'admin-2' },
      ]);

      const result = await service.rejectOrder('asg-1', 'user-1', 'no stock');

      expect(supplierAssign.assignSupplier).not.toHaveBeenCalled();
      expect(notifications.create).toHaveBeenCalledTimes(2);
      expect(result.message).toMatch(/notified to assign another trader/);
    });

    it('reverting an ACCEPTED rejection with no remaining acceptances resets the order to CONFIRMED', async () => {
      prisma.orderAssignment.findUnique.mockResolvedValue(
        makeAssignment({ status: 'ACCEPTED' }),
      );
      // After rejecting, no assignment is ACCEPTED anymore.
      prisma.orderAssignment.findMany.mockResolvedValue([
        { id: 'asg-1', supplierId: TRADER.id, status: 'REJECTED' },
      ]);
      prisma.systemSetting.findUnique.mockResolvedValue({
        key: 'order_assignment_mode',
        value: 'manual',
      });
      prisma.user.findMany.mockResolvedValue([]);

      await service.rejectOrder('asg-1', 'user-1', 'changed mind');

      expect(prisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'order-1' },
          data: expect.objectContaining({ status: 'CONFIRMED', traderId: null }),
        }),
      );
      // Was ACCEPTED -> stock is restored (incremented back), not just unreserved.
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { itemId: 'item-1', supplierId: TRADER.id, reservedStock: { gte: 2 } },
          data: { reservedStock: { decrement: 2 }, stock: { increment: 2 } },
        }),
      );
    });
  });
});
