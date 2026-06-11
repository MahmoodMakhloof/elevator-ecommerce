import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SupplierListingsService } from './supplier-listings.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const TRADER_USER = {
  id: 'u1',
  role: 'TRADER',
  traderProfile: { id: 'tp1' },
};
const CUSTOMER_USER = { id: 'u2', role: 'CUSTOMER', traderProfile: null };

describe('SupplierListingsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let excel: { exportListingsToExcel: jest.Mock; parseListingsFromExcel: jest.Mock };
  let service: SupplierListingsService;

  beforeEach(() => {
    prisma = createMockPrisma(['user', 'item', 'supplierListing']);
    excel = {
      exportListingsToExcel: jest.fn().mockReturnValue(Buffer.from('xlsx')),
      parseListingsFromExcel: jest.fn(),
    };
    service = new SupplierListingsService(prisma as any, excel as any);
  });

  describe('create', () => {
    it('forbids users without a trader profile', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(
        service.create('u2', { itemId: 'i1', supplierPrice: 10, stock: 1, leadTimeDays: 0 }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.supplierListing.create).not.toHaveBeenCalled();
    });

    it('404s for a missing item', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.item.findUnique.mockResolvedValue(null);
      await expect(
        service.create('u1', { itemId: 'missing', supplierPrice: 10, stock: 1, leadTimeDays: 0 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects duplicates on the (itemId, supplierId) unique pair', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1' });
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'existing' });

      await expect(
        service.create('u1', { itemId: 'i1', supplierPrice: 10, stock: 1, leadTimeDays: 0 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.supplierListing.findUnique).toHaveBeenCalledWith({
        where: { itemId_supplierId: { itemId: 'i1', supplierId: 'tp1' } },
      });
      expect(prisma.supplierListing.create).not.toHaveBeenCalled();
    });

    it('binds the listing to the caller profile and defaults status ACTIVE', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1' });
      prisma.supplierListing.findUnique.mockResolvedValue(null);
      prisma.supplierListing.create.mockResolvedValue({ id: 'l1' });

      await service.create('u1', { itemId: 'i1', supplierPrice: 10, stock: 1, leadTimeDays: 2 });

      expect(prisma.supplierListing.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { itemId: 'i1', supplierId: 'tp1', supplierPrice: 10, stock: 1, leadTimeDays: 2, status: 'ACTIVE' },
        }),
      );
    });
  });

  describe('findOne', () => {
    it("403s on another supplier's listing", async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l9', supplierId: 'OTHER' });
      await expect(service.findOne('u1', 'l9')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('404s when the listing is missing', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue(null);
      await expect(service.findOne('u1', 'missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    it('returns the listing untouched when the dto is empty', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      const listing = { id: 'l1', supplierId: 'tp1', stock: 5 };
      prisma.supplierListing.findUnique.mockResolvedValue(listing);

      const res = await service.update('u1', 'l1', {});
      expect(res).toBe(listing);
      expect(prisma.supplierListing.update).not.toHaveBeenCalled();
    });

    it('updates only the provided fields', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', supplierId: 'tp1' });
      prisma.supplierListing.update.mockResolvedValue({ id: 'l1' });

      await service.update('u1', 'l1', { stock: 0, status: 'INACTIVE' as any });

      const arg = prisma.supplierListing.update.mock.calls[0][0];
      expect(arg.where).toEqual({ id: 'l1' });
      expect(arg.data).toEqual({ stock: 0, status: 'INACTIVE' });
    });
  });

  describe('remove', () => {
    it('verifies ownership before deleting', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l9', supplierId: 'OTHER' });
      await expect(service.remove('u1', 'l9')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.supplierListing.delete).not.toHaveBeenCalled();
    });

    it('deletes own listing by id', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', supplierId: 'tp1' });
      prisma.supplierListing.delete.mockResolvedValue({});

      const res = await service.remove('u1', 'l1');
      expect(prisma.supplierListing.delete).toHaveBeenCalledWith({ where: { id: 'l1' } });
      expect(res.message).toMatch(/deleted/i);
    });
  });

  describe('importFromExcel', () => {
    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
    });

    it('counts updates, creates and errors per row', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-upd', item_name: 'Upd', supplier_price: 70, stock: 7 },
        { item_id: 'i-new', item_name: 'New', supplier_price: 30, stock: 3 },
        { item_id: 'i-missing', item_name: 'Ghost', supplier_price: 1, stock: 1 },
      ]);
      prisma.item.findUnique
        .mockResolvedValueOnce({ id: 'i-upd' })
        .mockResolvedValueOnce({ id: 'i-new' })
        .mockResolvedValueOnce(null);
      prisma.supplierListing.findUnique
        .mockResolvedValueOnce({ id: 'l-upd' }) // existing listing for i-upd
        .mockResolvedValueOnce(null); // none for i-new
      prisma.supplierListing.update.mockResolvedValue({});
      prisma.supplierListing.create.mockResolvedValue({});

      const res = await service.importFromExcel('u1', Buffer.from(''));

      expect(res).toEqual({
        created: 1,
        updated: 1,
        errors: [expect.stringContaining('i-missing')],
      });
      expect(prisma.supplierListing.update).toHaveBeenCalledWith({
        where: { id: 'l-upd' },
        data: { supplierPrice: 70, stock: 7 },
      });
      expect(prisma.supplierListing.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          itemId: 'i-new',
          supplierId: 'tp1',
          supplierPrice: 30,
          stock: 3,
          status: 'ACTIVE',
        }),
      });
    });

    it('forbids non-traders', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.importFromExcel('u2', Buffer.from(''))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('exportToExcel', () => {
    it('maps own listings to rows for the excel service', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findMany.mockResolvedValue([
        {
          id: 'l1',
          itemId: 'i1',
          supplierPrice: 500,
          stock: 20,
          item: { name: 'Motor' },
        },
      ]);

      await service.exportToExcel('u1');

      expect(prisma.supplierListing.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { supplierId: 'tp1' } }),
      );
      expect(excel.exportListingsToExcel).toHaveBeenCalledWith([
        { item_id: 'i1', item_name: 'Motor', supplier_price: 500, stock: 20 },
      ]);
    });
  });
});
