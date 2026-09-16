import { ActivityLogsService } from './activity-logs.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { ActivityType } from '@prisma/client';

describe('ActivityLogsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: ActivityLogsService;

  beforeEach(() => {
    prisma = createMockPrisma(['activityLog', 'subOrder']);
    service = new ActivityLogsService(prisma as any);
  });

  describe('create', () => {
    it('defaults metadata to an empty object', async () => {
      prisma.activityLog.create.mockResolvedValue({ id: 'l1' });
      await service.create({
        type: ActivityType.SYSTEM_EVENT,
        entityType: 'order',
        action: 'created',
        description: 'd',
      });

      expect(prisma.activityLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ metadata: {} }),
        }),
      );
    });
  });

  describe('findAll', () => {
    beforeEach(() => {
      prisma.activityLog.findMany.mockResolvedValue([]);
      prisma.activityLog.count.mockResolvedValue(0);
    });

    it('builds a where clause only from provided filters', async () => {
      await service.findAll({
        type: ActivityType.ORDER_CREATED,
        entityType: 'order',
        entityId: 'e1',
      });

      expect(prisma.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { type: ActivityType.ORDER_CREATED, entityType: 'order', entityId: 'e1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(prisma.activityLog.count).toHaveBeenCalledWith({
        where: { type: ActivityType.ORDER_CREATED, entityType: 'order', entityId: 'e1' },
      });
    });

    it('defaults to limit 100 / offset 0 and echoes them in the result', async () => {
      const res = await service.findAll({});
      expect(prisma.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100, skip: 0, where: {} }),
      );
      expect(res).toEqual({ logs: [], total: 0, limit: 100, offset: 0 });
    });
  });

  describe('logOrderStatusChanged', () => {
    it('records old/new status in metadata and description', async () => {
      prisma.activityLog.create.mockResolvedValue({ id: 'l1' });
      await service.logOrderStatusChanged('o1', 'u1', '1001', 'PENDING', 'SHIPPED');

      expect(prisma.activityLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: ActivityType.ORDER_STATUS_CHANGED,
            entityId: 'o1',
            description: 'Order #1001 status changed from PENDING to SHIPPED',
            metadata: expect.objectContaining({ oldStatus: 'PENDING', newStatus: 'SHIPPED' }),
          }),
        }),
      );
    });
  });

  it('records automated order changes without a fictitious user', async () => {
    await service.logOrderStatusChanged('o1', undefined, '1001', 'PENDING', 'SHIPPED');
    expect(prisma.activityLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: undefined, entityId: 'o1' }),
    }));
  });

  it('stores trader actions against the trader profile', async () => {
    await service.logSubOrderStatusChanged('s1', undefined, 'SHIPPED', 'DELIVERY_FAILED', undefined, 't1');
    expect(prisma.activityLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: undefined, traderId: 't1' }),
    }));
  });

  describe('logSubOrderAccepted', () => {
    it('is a no-op (returns undefined) when the suborder does not exist', async () => {
      prisma.subOrder.findUnique.mockResolvedValue(null);
      await expect(service.logSubOrderAccepted('missing', 't1')).resolves.toBeUndefined();
      expect(prisma.activityLog.create).not.toHaveBeenCalled();
    });
  });
});
