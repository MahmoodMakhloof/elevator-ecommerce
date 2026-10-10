import { OrderStatus } from '@prisma/client';
import { ProjectOrdersService } from './project-orders.service';

/**
 * A supplier marks its own project order DELIVERED. That self-report must
 * never, by itself, mark a non-COD order PAID, and the customer always hears
 * about it.
 */
describe('ProjectOrdersService — supplier-marked DELIVERED', () => {
  const build = (paymentMethod: string | null) => {
    const order = {
      id: 'po-1',
      orderNumber: 'PRJ-1',
      userId: 'cust-1',
      projectId: 'proj-1',
      traderId: 'tr-1',
      status: OrderStatus.SHIPPED,
      paymentMethod,
      paymentStatus: 'PENDING',
      items: [],
    };
    const prisma: any = {
      projectOrder: {
        findUnique: jest.fn().mockResolvedValue(order),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockImplementation(({ data }: any) => ({ ...order, ...data })),
        count: jest.fn().mockResolvedValue(1),
      },
      supplierListing: { updateMany: jest.fn() },
      $transaction: jest.fn((cb: any) => cb(prisma)),
    };
    const commission = { accrueProjectOrderCommission: jest.fn().mockResolvedValue({}) };
    const notifications = { create: jest.fn().mockResolvedValue({}) };
    const service = new ProjectOrdersService(
      prisma,
      commission as any,
      { createDeliveryNote: jest.fn() } as any,
      {} as any,
      notifications as any,
    );
    return { service, prisma, commission, notifications };
  };

  const paidWrites = (prisma: any) =>
    prisma.projectOrder.update.mock.calls.filter(
      ([arg]: any) => arg.data?.paymentStatus === 'PAID',
    );

  it('does not mark a bank-transfer order PAID on the supplier’s own delivery mark', async () => {
    const { service, prisma, commission } = build('BANK_TRANSFER');
    await service.updateStatus('po-1', OrderStatus.DELIVERED, 'tr-1');
    expect(commission.accrueProjectOrderCommission).toHaveBeenCalledWith('po-1');
    expect(paidWrites(prisma)).toHaveLength(0);
  });

  it('marks a COD order PAID on delivery (cash collected at the door)', async () => {
    const { service, prisma } = build('CASH_ON_DELIVERY');
    await service.updateStatus('po-1', OrderStatus.DELIVERED, 'tr-1');
    expect(paidWrites(prisma)).toHaveLength(1);
  });

  it('always notifies the customer of a supplier-marked delivery', async () => {
    const { service, notifications } = build('BANK_TRANSFER');
    await service.updateStatus('po-1', OrderStatus.DELIVERED, 'tr-1');
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'cust-1',
        metadata: expect.objectContaining({ status: OrderStatus.DELIVERED }),
      }),
    );
  });
});
