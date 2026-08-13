import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ItemsService } from './items.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const ADMIN = { id: 'admin-1', role: 'ADMIN' };
const TRADER = { id: 'trader-1', role: 'TRADER' };

describe('ItemsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let activityLogs: { create: jest.Mock };
  let service: ItemsService;

  beforeEach(() => {
    prisma = createMockPrisma([
      'user',
      'category',
      'brand',
      'item',
      'supplierListing',
      'orderItem',
      'subOrderItem',
      'projectOrderItem',
      'returnRequestItem',
      'billOfMaterialItem',
    ]);
    prisma.orderItem.count.mockResolvedValue(0);
    prisma.subOrderItem.count.mockResolvedValue(0);
    prisma.projectOrderItem.count.mockResolvedValue(0);
    prisma.returnRequestItem.count.mockResolvedValue(0);
    prisma.billOfMaterialItem.count.mockResolvedValue(0);
    activityLogs = { create: jest.fn().mockResolvedValue(undefined) };
    service = new ItemsService(prisma as any, activityLogs as any);
  });

  describe('create', () => {
    it('forbids non-admin users even if they pass the guard', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER);
      await expect(
        service.create('trader-1', { name: 'X', categoryId: 'c1' } as any),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.item.create).not.toHaveBeenCalled();
    });

    it('404s when the category does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(
        service.create('admin-1', { name: 'X', categoryId: 'missing' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.item.create).not.toHaveBeenCalled();
    });

    it('rejects a category that is not a sub-category', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      // parentId null => a main category
      prisma.category.findUnique.mockResolvedValue({ id: 'main', parentId: null });
      await expect(
        service.create('admin-1', { name: 'X', categoryId: 'main' } as any),
      ).rejects.toThrow(/sub-category/i);
      expect(prisma.item.create).not.toHaveBeenCalled();
    });

    it('creates with minStock default 10 and logs ITEM_CREATED', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', parentId: 'main' });
      prisma.item.create.mockResolvedValue({ id: 'i1', name: 'X' });

      await service.create('admin-1', { name: 'X', categoryId: 'c1' } as any);

      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ minStock: 10, categoryId: 'c1' }),
        }),
      );
      expect(activityLogs.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_CREATED', entityId: 'i1', userId: 'admin-1' }),
      );
    });

    it('links a brand when brandId is given', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', parentId: 'main' });
      prisma.brand.findUnique.mockResolvedValue({ id: 'b1', name: 'EGEC' });
      prisma.item.create.mockResolvedValue({ id: 'i1', name: 'X' });

      await service.create('admin-1', { name: 'X', categoryId: 'c1', brandId: 'b1' } as any);

      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ brandId: 'b1' }) }),
      );
    });

    it('404s when brandId does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', parentId: 'main' });
      prisma.brand.findUnique.mockResolvedValue(null);

      await expect(
        service.create('admin-1', { name: 'X', categoryId: 'c1', brandId: 'ghost' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.item.create).not.toHaveBeenCalled();
    });

    it('returns the linked brand alongside the category', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', parentId: 'main' });
      prisma.item.create.mockResolvedValue({ id: 'i1', name: 'X' });

      await service.create('admin-1', { name: 'X', categoryId: 'c1' } as any);

      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({ include: { category: true, brandRef: true } }),
      );
    });
  });

  describe('update', () => {
    it('forbids non-admins', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER);
      await expect(service.update('trader-1', 'i1', { name: 'Y' } as any)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.item.update).not.toHaveBeenCalled();
    });

    it('404s when a new categoryId does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1' });
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(
        service.update('admin-1', 'i1', { categoryId: 'missing' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.item.update).not.toHaveBeenCalled();
    });

    it('only includes provided fields in the update payload', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      // Item already has a slug -> no backfill, so only provided fields change.
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', slug: 'old' });
      prisma.item.update.mockResolvedValue({ id: 'i1', name: 'New' });

      await service.update('admin-1', 'i1', { name: 'New', minStock: 5 } as any);

      const arg = prisma.item.update.mock.calls[0][0];
      expect(arg.where).toEqual({ id: 'i1' });
      expect(arg.data).toEqual({ name: 'New', minStock: 5 });
    });

    it('404s when a new brandId does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', slug: 'old' });
      prisma.brand.findUnique.mockResolvedValue(null);

      await expect(
        service.update('admin-1', 'i1', { brandId: 'ghost' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.item.update).not.toHaveBeenCalled();
    });

    // Clearing the brand is a legitimate edit, and null must not be read as "unset".
    it('accepts null to unlink the brand without looking it up', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', slug: 'old' });
      prisma.item.update.mockResolvedValue({ id: 'i1' });

      await service.update('admin-1', 'i1', { brandId: null } as any);

      expect(prisma.brand.findUnique).not.toHaveBeenCalled();
      expect(prisma.item.update.mock.calls[0][0].data).toEqual({ brandId: null });
    });

    it('backfills a slug when a legacy item has none', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      // findUnique serves both the item load and the slug-uniqueness probe; the
      // item lacks a slug, and returning it for the probe (id === excludeId)
      // means the base slug is considered free.
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', nameAr: 'باب' });
      prisma.item.update.mockResolvedValue({ id: 'i1' });

      await service.update('admin-1', 'i1', { minStock: 5 } as any);

      const arg = prisma.item.update.mock.calls[0][0];
      expect(arg.data.slug).toBe('باب');
      expect(arg.data.minStock).toBe(5);
    });
  });

  describe('remove', () => {
    it('forbids non-admins', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER);
      await expect(service.remove('trader-1', 'i1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.item.delete).not.toHaveBeenCalled();
    });

    it('refuses to delete when supplier listings exist', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'X' });
      prisma.supplierListing.count.mockResolvedValue(2);

      await expect(service.remove('admin-1', 'i1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.supplierListing.count).toHaveBeenCalledWith({ where: { itemId: 'i1' } });
      expect(prisma.item.delete).not.toHaveBeenCalled();
    });

    it('refuses to delete when referenced by historical order lines', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'X' });
      prisma.supplierListing.count.mockResolvedValue(0);
      prisma.orderItem.count.mockResolvedValue(3);

      await expect(service.remove('admin-1', 'i1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.item.delete).not.toHaveBeenCalled();
    });

    it('refuses to delete when referenced by BOM items', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'X' });
      prisma.supplierListing.count.mockResolvedValue(0);
      prisma.billOfMaterialItem.count.mockResolvedValue(1);

      await expect(service.remove('admin-1', 'i1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.item.delete).not.toHaveBeenCalled();
    });

    it('deletes when no listings or historical references exist and logs ITEM_DELETED', async () => {
      prisma.user.findUnique.mockResolvedValue(ADMIN);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'X' });
      prisma.supplierListing.count.mockResolvedValue(0);
      prisma.orderItem.count.mockResolvedValue(0);
      prisma.subOrderItem.count.mockResolvedValue(0);
      prisma.projectOrderItem.count.mockResolvedValue(0);
      prisma.returnRequestItem.count.mockResolvedValue(0);
      prisma.billOfMaterialItem.count.mockResolvedValue(0);
      prisma.item.delete.mockResolvedValue({ id: 'i1' });

      const res = await service.remove('admin-1', 'i1');

      expect(prisma.item.delete).toHaveBeenCalledWith({ where: { id: 'i1' } });
      expect(activityLogs.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_DELETED', entityId: 'i1' }),
      );
      expect(res.message).toMatch(/deleted/i);
    });
  });

  describe('findOne', () => {
    it('404s when missing', async () => {
      prisma.item.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
