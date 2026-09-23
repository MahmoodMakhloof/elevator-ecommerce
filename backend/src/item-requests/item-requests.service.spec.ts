import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ItemRequestsService } from './item-requests.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const TRADER_USER = { id: 'u1', role: 'TRADER', traderProfile: { id: 'tp1' } };
const OTHER_TRADER_USER = { id: 'u3', role: 'TRADER', traderProfile: { id: 'tp2' } };
const CUSTOMER_USER = { id: 'u2', role: 'CUSTOMER', traderProfile: null };

const PENDING_REQ = {
  id: 'r1',
  supplierId: 'tp1',
  name: 'Gearless Machine',
  nameAr: null,
  description: null,
  descriptionAr: null,
  categoryId: 'c1',
  categoryNote: null,
  brand: 'Montanari',
  specifications: null,
  images: null,
  status: 'PENDING',
};

describe('ItemRequestsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let notifications: { create: jest.Mock };
  let service: ItemRequestsService;

  beforeEach(() => {
    prisma = createMockPrisma(['user', 'item', 'category', 'itemRequest']);
    notifications = { create: jest.fn() };
    service = new ItemRequestsService(prisma as any, notifications as any);
    prisma.itemRequest.updateMany.mockResolvedValue({ count: 1 }); // guarded claim wins by default
  });

  describe('create', () => {
    const dto = { name: 'Gearless Machine', categoryId: 'c1' };

    it('forbids users without a trader profile', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.create('u2', dto as any)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.itemRequest.create).not.toHaveBeenCalled();
    });

    it('404s for a missing category', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.create('u1', dto as any)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('creates a PENDING request bound to the caller profile and notifies admins', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.category.findUnique.mockResolvedValue({ id: 'c1' });
      prisma.itemRequest.create.mockResolvedValue({ ...PENDING_REQ });

      const result = await service.create('u1', dto as any);

      expect(prisma.itemRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ supplierId: 'tp1', name: 'Gearless Machine' }),
        }),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_SUBMITTED' }),
      );
      // admin notification => neither userId nor traderId
      expect(notifications.create.mock.calls[0][0].userId).toBeUndefined();
      expect(notifications.create.mock.calls[0][0].traderId).toBeUndefined();
      expect(result.id).toBe('r1');
    });
  });

  describe('findMine', () => {
    it('forbids non-traders', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.findMine('u2')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('lists only own requests, newest first', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findMany.mockResolvedValue([PENDING_REQ]);
      await service.findMine('u1');
      expect(prisma.itemRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { supplierId: 'tp1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
    });
  });

  describe('cancel', () => {
    it('404s on a missing request', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue(null);
      await expect(service.cancel('u1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it("403s on another supplier's request (no IDOR)", async () => {
      prisma.user.findUnique.mockResolvedValue(OTHER_TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      await expect(service.cancel('u3', 'r1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.itemRequest.update).not.toHaveBeenCalled();
    });

    it('409s when the request is not PENDING', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'APPROVED' });
      await expect(service.cancel('u1', 'r1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('marks a PENDING own request CANCELLED', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.itemRequest.findUniqueOrThrow.mockResolvedValue({ ...PENDING_REQ, status: 'CANCELLED' });
      const result = await service.cancel('u1', 'r1');
      expect(prisma.itemRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'r1', status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      expect(result.status).toBe('CANCELLED');
    });

    it('409s when a concurrent review already moved the request (guarded write loses)', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique
        .mockResolvedValueOnce({ ...PENDING_REQ })
        .mockResolvedValueOnce({ ...PENDING_REQ, status: 'APPROVED' });
      prisma.itemRequest.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.cancel('u1', 'r1')).rejects.toThrow(/already approved/);
    });
  });

  describe('findSimilarItems', () => {
    it('rejects queries shorter than 2 chars', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      await expect(service.findSimilarItems('u1', 'a')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('searches name, nameAr and brand with a limit', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.item.findMany.mockResolvedValue([]);
      await service.findSimilarItems('u1', 'gear');
      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { name: { contains: 'gear' } },
              { nameAr: { contains: 'gear' } },
              { brand: { contains: 'gear' } },
            ],
          },
          take: 8,
        }),
      );
    });
  });

  describe('findAllForAdmin', () => {
    it('passes the status filter through', async () => {
      prisma.itemRequest.findMany.mockResolvedValue([]);
      await service.findAllForAdmin('PENDING');
      expect(prisma.itemRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'PENDING' } }),
      );
    });

    it('omits the where clause without a filter', async () => {
      prisma.itemRequest.findMany.mockResolvedValue([]);
      await service.findAllForAdmin(undefined);
      expect(prisma.itemRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
  });

  describe('approve', () => {
    it('404s on a missing request', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue(null);
      await expect(service.approve('admin1', 'nope', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s when the request is not PENDING', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'CANCELLED' });
      await expect(service.approve('admin1', 'r1', {})).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('creates the Item and marks the request APPROVED in one transaction, then notifies the supplier', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', parentId: 'main' });
      prisma.item.create.mockResolvedValue({ id: 'item9', name: 'Gearless Machine' });
      prisma.itemRequest.update.mockResolvedValue({
        ...PENDING_REQ,
        status: 'APPROVED',
        resultingItemId: 'item9',
      });

      const result = await service.approve('admin1', 'r1', {});

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: 'Gearless Machine', categoryId: 'c1' }),
        }),
      );
      expect(prisma.itemRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'r1', status: 'PENDING' },
        data: expect.objectContaining({ status: 'APPROVED', reviewedById: 'admin1' }),
      });
      expect(prisma.itemRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'r1' },
          data: { resultingItemId: 'item9' },
        }),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_REVIEWED', traderId: 'tp1' }),
      );
      expect(result.status).toBe('APPROVED');
    });

    it('409s and creates no Item when a concurrent approval already claimed the request', async () => {
      prisma.itemRequest.findUnique
        .mockResolvedValueOnce({ ...PENDING_REQ })
        .mockResolvedValueOnce({ ...PENDING_REQ, status: 'APPROVED' });
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', parentId: 'main' });
      prisma.itemRequest.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.approve('admin1', 'r1', {})).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.item.create).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it('applies admin overrides (and validates an overridden category)', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue({ id: 'c2', parentId: 'main' });
      prisma.item.create.mockResolvedValue({ id: 'item9' });
      prisma.itemRequest.update.mockResolvedValue({ ...PENDING_REQ, status: 'APPROVED' });

      await service.approve('admin1', 'r1', { name: 'Fixed Name', categoryId: 'c2' });

      expect(prisma.category.findUnique).toHaveBeenCalledWith({ where: { id: 'c2' } });
      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: 'Fixed Name', categoryId: 'c2' }),
        }),
      );
    });

    it('rejects approval onto a main category and leaves the request untouched', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue({ id: 'main', parentId: null });

      await expect(
        service.approve('admin1', 'r1', { categoryId: 'main' }),
      ).rejects.toThrow(/sub-category/i);

      // Must fail before the transaction so the request stays PENDING.
      expect(prisma.item.create).not.toHaveBeenCalled();
      expect(prisma.itemRequest.update).not.toHaveBeenCalled();
    });

    it('404s when an overridden category does not exist', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(
        service.approve('admin1', 'r1', { categoryId: 'ghost' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.item.create).not.toHaveBeenCalled();
    });
  });

  describe('merge', () => {
    it('404s when the target item does not exist', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.item.findUnique.mockResolvedValue(null);
      await expect(service.merge('admin1', 'r1', { itemId: 'ghost' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s when the request is not PENDING', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'REJECTED' });
      await expect(service.merge('admin1', 'r1', { itemId: 'i1' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('links the request to the existing item and notifies the supplier', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'Existing' });
      prisma.itemRequest.findUniqueOrThrow.mockResolvedValue({
        ...PENDING_REQ,
        status: 'MERGED',
        resultingItemId: 'i1',
      });

      const result = await service.merge('admin1', 'r1', { itemId: 'i1' });

      expect(prisma.itemRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'r1', status: 'PENDING' },
        data: expect.objectContaining({
          status: 'MERGED',
          resultingItemId: 'i1',
          reviewedById: 'admin1',
        }),
      });
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_REVIEWED', traderId: 'tp1' }),
      );
      expect(result.status).toBe('MERGED');
    });
  });

  describe('reject', () => {
    it('409s when the request is not PENDING', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'MERGED' });
      await expect(
        service.reject('admin1', 'r1', { reason: 'duplicate' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('stores the reason and notifies the supplier', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.itemRequest.findUniqueOrThrow.mockResolvedValue({
        ...PENDING_REQ,
        status: 'REJECTED',
        rejectionReason: 'No demand',
      });

      const result = await service.reject('admin1', 'r1', { reason: 'No demand' });

      expect(prisma.itemRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'r1', status: 'PENDING' },
        data: expect.objectContaining({
          status: 'REJECTED',
          rejectionReason: 'No demand',
          reviewedById: 'admin1',
        }),
      });
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_REVIEWED', traderId: 'tp1' }),
      );
      expect(result.status).toBe('REJECTED');
    });
  });
});
