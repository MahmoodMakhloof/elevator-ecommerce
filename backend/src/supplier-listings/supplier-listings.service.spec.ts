import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SupplierListingsService } from './supplier-listings.service';
import { PriceGuardService } from './price-guard.service';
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
  let notifications: { create: jest.Mock };
  let service: SupplierListingsService;

  beforeEach(() => {
    prisma = createMockPrisma([
      'user',
      'item',
      'supplierListing',
      'listingPriceHistory',
      'subOrderItem',
    ]);
    prisma.supplierListing.findMany.mockResolvedValue([]); // default: no market for the item
    prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 }); // guarded writes succeed by default
    prisma.subOrderItem.count.mockResolvedValue(0);
    excel = {
      exportListingsToExcel: jest.fn().mockReturnValue(Buffer.from('xlsx')),
      parseListingsFromExcel: jest.fn(),
    };
    notifications = { create: jest.fn() };
    service = new SupplierListingsService(
      prisma as any,
      excel as any,
      new PriceGuardService(prisma as any),
      notifications as any,
    );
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
      expect(res).toMatchObject(listing);
      expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    });

    it('updates only the provided fields', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', supplierId: 'tp1' });
      prisma.supplierListing.findUniqueOrThrow.mockResolvedValue({ id: 'l1' });

      await service.update('u1', 'l1', { stock: 0, status: 'INACTIVE' as any });

      const arg = prisma.supplierListing.updateMany.mock.calls[0][0];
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
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', itemId: 'i1', supplierId: 'tp1' });
      prisma.supplierListing.delete.mockResolvedValue({});

      const res = await service.remove('u1', 'l1');
      expect(prisma.supplierListing.delete).toHaveBeenCalledWith({ where: { id: 'l1' } });
      expect(res.message).toMatch(/deleted/i);
    });

    it('rejects deletion when the listing is referenced by active orders', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', itemId: 'i1', supplierId: 'tp1' });
      prisma.subOrderItem.count.mockResolvedValue(1);

      await expect(service.remove('u1', 'l1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.supplierListing.delete).not.toHaveBeenCalled();
    });
  });

  describe('importFromExcel', () => {
    /**
     * The import batches its reads: one item lookup, the supplier's own
     * listings (where.supplierId is the caller) and other suppliers' active
     * listings (where.supplierId is { not }).
     */
    const mockCatalog = ({
      items,
      own = [],
      market = [],
    }: {
      items: string[];
      own?: Array<{ id: string; itemId: string; supplierPrice: number; stock?: number }>;
      market?: Array<{ itemId: string; supplierPrice: number }>;
    }) => {
      prisma.item.findMany.mockResolvedValue(items.map((id) => ({ id, images: [`/uploads/${id}.jpg`] })));
      prisma.supplierListing.findMany.mockImplementation(async (args: any) =>
        typeof args?.where?.supplierId === 'string' ? own : market,
      );
    };

    const EMPTY_COUNTS = { unchanged: 0, skipped: 0, excluded: 0 };

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
    });

    it('counts updates, creates and errors per row', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-upd', item_name: 'Upd', supplier_price: 70, stock: 7 },
        { item_id: 'i-new', item_name: 'New', supplier_price: 30, stock: 3 },
        { item_id: 'i-missing', item_name: 'Ghost', supplier_price: 1, stock: 1 },
      ]);
      mockCatalog({
        items: ['i-upd', 'i-new'],
        own: [{ id: 'l-upd', itemId: 'i-upd', supplierPrice: 70, stock: 2 }],
      });
      prisma.supplierListing.create.mockResolvedValue({});

      const res = await service.importFromExcel('u1', Buffer.from(''));

      expect(res).toEqual({
        created: 1,
        updated: 1,
        flagged: 0,
        ...EMPTY_COUNTS,
        errors: [expect.stringContaining('i-missing')],
        rowErrors: [
          expect.objectContaining({ row: 3, itemId: 'i-missing', itemName: 'Ghost', code: 'ITEM_NOT_FOUND' }),
        ],
      });
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith({
        where: { id: 'l-upd', stock: 2 },
        data: { supplierPrice: 70, stock: 7 },
      });
      // stock-only change: no price-history row for it
      expect(prisma.listingPriceHistory.create).toHaveBeenCalledTimes(1);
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

    it('dry run previews verdicts per row without writing anything', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-a', item_name: 'A', supplier_price: 10, stock: 1 },
        { item_id: 'i-missing', item_name: 'Ghost', supplier_price: 1, stock: 1 },
      ]);
      mockCatalog({
        items: ['i-a'],
        own: [{ id: 'l-a', itemId: 'i-a', supplierPrice: 100, stock: 4 }],
        market: [
          { itemId: 'i-a', supplierPrice: 9000 },
          { itemId: 'i-a', supplierPrice: 11000 },
        ],
      });

      const res = await service.importFromExcel('u1', Buffer.from(''), true);

      expect(res.dryRun).toBe(true);
      expect(res.rows[0]).toMatchObject({
        row: 1,
        images: ['/uploads/i-a.jpg'],
        item_id: 'i-a',
        change: 'UPDATE',
        current_price: 100,
        current_stock: 4,
        verdict: 'REVIEW',
        basis: 'MARKET_MEDIAN',
      });
      expect(res.rows[1]).toMatchObject({
        row: 2,
        images: null,
        item_id: 'i-missing',
        error: expect.stringContaining('not found'),
        errorCode: 'ITEM_NOT_FOUND',
      });
      expect(res.summary).toEqual({ ok: 0, warn: 0, review: 1, errors: 1, ...EMPTY_COUNTS });

      expect(prisma.supplierListing.create).not.toHaveBeenCalled();
      expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
      expect(prisma.listingPriceHistory.create).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it('reports bad price, bad stock and duplicate rows with stable codes, in preview and on commit', async () => {
      const rows = [
        { item_id: 'i-ok', item_name: 'Ok', supplier_price: 10, stock: 1 },
        { item_id: 'i-zero', item_name: 'Zero', supplier_price: 0, stock: 1 },
        { item_id: 'i-nan', item_name: 'NaN', supplier_price: NaN, stock: 1 },
        { item_id: 'i-neg', item_name: 'Neg', supplier_price: 10, stock: -1 },
        { item_id: 'i-frac', item_name: 'Frac', supplier_price: 10, stock: 1.5 },
        { item_id: 'i-ok', item_name: 'Ok again', supplier_price: 12, stock: 2 },
      ];
      excel.parseListingsFromExcel.mockReturnValue(rows);
      mockCatalog({ items: ['i-ok'] });
      prisma.supplierListing.create.mockResolvedValue({ id: 'l-ok' });

      const preview = await service.importFromExcel('u1', Buffer.from(''), true);
      expect(preview.rows.map((r) => r.errorCode ?? null)).toEqual([
        null,
        'PRICE_NOT_POSITIVE',
        'PRICE_NOT_POSITIVE',
        'INVALID_STOCK',
        'INVALID_STOCK',
        'DUPLICATE_ROW',
      ]);
      expect(preview.summary.errors).toBe(5);

      const res = await service.importFromExcel('u1', Buffer.from(''));
      expect(res.created).toBe(1);
      expect(res.rowErrors.map((e) => [e.row, e.code])).toEqual([
        [2, 'PRICE_NOT_POSITIVE'],
        [3, 'PRICE_NOT_POSITIVE'],
        [4, 'INVALID_STOCK'],
        [5, 'INVALID_STOCK'],
        [6, 'DUPLICATE_ROW'],
      ]);
      expect(res.errors).toHaveLength(5);
    });

    it('skips rows with an empty price and rows identical to the current listing', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-blank', item_name: 'Not sold', supplier_price: NaN, stock: 0, price_blank: true },
        { item_id: 'i-same', item_name: 'Same', supplier_price: 50, stock: 5 },
        { item_id: 'i-new', item_name: 'New', supplier_price: 20, stock: 2 },
      ]);
      mockCatalog({
        items: ['i-same', 'i-new'],
        own: [{ id: 'l-same', itemId: 'i-same', supplierPrice: 50, stock: 5 }],
      });
      prisma.supplierListing.create.mockResolvedValue({ id: 'l-new' });

      const preview = await service.importFromExcel('u1', Buffer.from(''), true);
      expect(preview.rows.map((r) => [r.row, r.item_id, r.change])).toEqual([[3, 'i-new', 'NEW']]);
      expect(preview.summary).toMatchObject({ ok: 1, errors: 0, skipped: 1, unchanged: 1 });
      expect(preview.total).toBe(3);

      const res = await service.importFromExcel('u1', Buffer.from(''));
      expect(res).toMatchObject({ created: 1, updated: 0, skipped: 1, unchanged: 1, errors: [] });
      expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    });

    it('applies the preview edits: unticked rows are left out, edited rows use the new values', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-a', item_name: 'A', supplier_price: 10, stock: 1 },
        { item_id: 'i-b', item_name: 'B', supplier_price: 0, stock: 1 },
        { item_id: 'i-c', item_name: 'C', supplier_price: NaN, stock: 0, price_blank: true },
      ]);
      mockCatalog({ items: ['i-a', 'i-b', 'i-c'] });
      prisma.supplierListing.create.mockResolvedValue({ id: 'l' });

      const res = await service.importFromExcel('u1', Buffer.from(''), false, {
        exclude: [1],
        overrides: { 2: { supplierPrice: 40 }, 3: { supplierPrice: 15, stock: 6 } },
      });

      expect(res).toMatchObject({ created: 2, excluded: 1, skipped: 0, errors: [] });
      const created = prisma.supplierListing.create.mock.calls.map((c) => c[0].data);
      expect(created.map((d) => [d.itemId, d.supplierPrice, d.stock])).toEqual([
        ['i-b', 40, 1],
        ['i-c', 15, 6],
      ]);
    });

    it('commit holds deviant rows as PENDING_REVIEW, records EXCEL audit rows and one aggregate notification pair', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-dev', item_name: 'Deviant', supplier_price: 500, stock: 2 },
      ]);
      mockCatalog({ items: ['i-dev'], market: [{ itemId: 'i-dev', supplierPrice: 100 }] });
      prisma.supplierListing.create.mockResolvedValue({ id: 'l-dev' });

      const res = await service.importFromExcel('u1', Buffer.from(''));

      expect(res).toEqual({
        created: 1,
        updated: 0,
        flagged: 1,
        ...EMPTY_COUNTS,
        errors: [],
        rowErrors: [],
      });
      expect(prisma.supplierListing.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ status: 'PENDING_REVIEW', supplierPrice: 500 }),
      });
      expect(prisma.listingPriceHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          source: 'EXCEL',
          verdict: 'REVIEW',
          oldPrice: null,
          newPrice: 500,
        }),
      });
      // one admin + one supplier aggregate notification, not one pair per row
      expect(notifications.create).toHaveBeenCalledTimes(2);
      const calls = notifications.create.mock.calls.map((c) => c[0]);
      expect(calls.some((c) => c.type === 'LISTING_PRICE_FLAGGED' && c.traderId === 'tp1')).toBe(true);
      expect(calls.some((c) => c.type === 'LISTING_PRICE_FLAGGED' && !c.traderId && !c.userId)).toBe(true);
    });

    it('commit forces PENDING_REVIEW on updates of existing listings when the new price is deviant', async () => {
      excel.parseListingsFromExcel.mockReturnValue([
        { item_id: 'i-upd', item_name: 'Upd', supplier_price: 500, stock: 7 },
      ]);
      mockCatalog({
        items: ['i-upd'],
        own: [{ id: 'l-upd', itemId: 'i-upd', supplierPrice: 100, stock: 7 }],
        market: [{ itemId: 'i-upd', supplierPrice: 100 }],
      });

      const res = await service.importFromExcel('u1', Buffer.from(''));

      expect(res.flagged).toBe(1);
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith({
        where: { id: 'l-upd', stock: 7 },
        data: { supplierPrice: 500, stock: 7, status: 'PENDING_REVIEW' },
      });
      expect(prisma.listingPriceHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ source: 'EXCEL', oldPrice: 100, newPrice: 500 }),
      });
    });
  });

  describe('quickEdit', () => {
    // Both item lookups (names, then photos) go through item.findMany.
    const mockCatalog = ({
      items,
      own = [],
      market = [],
    }: {
      items: Array<{ id: string; name: string; nameAr?: string | null }>;
      own?: Array<{ id: string; itemId: string; supplierPrice: number; stock: number }>;
      market?: Array<{ itemId: string; supplierPrice: number }>;
    }) => {
      prisma.item.findMany.mockResolvedValue(items.map((i) => ({ ...i, images: null })));
      prisma.supplierListing.findMany.mockImplementation(async (args: any) =>
        typeof args?.where?.supplierId === 'string' ? own : market,
      );
    };

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
    });

    it('forbids non-traders', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.quickEdit('u2', [], true)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('previews like an import: Arabic names, NEW vs UPDATE, empty price skipped, empty stock is 0', async () => {
      mockCatalog({
        items: [
          { id: 'i-new', name: 'Rope', nameAr: 'حبل' },
          { id: 'i-upd', name: 'Door', nameAr: null },
          { id: 'i-skip', name: 'Skip' },
        ],
        own: [{ id: 'l-upd', itemId: 'i-upd', supplierPrice: 100, stock: 3 }],
      });

      const res = await service.quickEdit(
        'u1',
        [
          { itemId: 'i-new', supplierPrice: 50, stock: null },
          { itemId: 'i-upd', supplierPrice: 110, stock: 4 },
          { itemId: 'i-skip', supplierPrice: null, stock: 9 },
        ],
        true,
      );

      expect(res.summary.skipped).toBe(1);
      expect(res.rows).toEqual([
        expect.objectContaining({ row: 1, item_id: 'i-new', item_name: 'حبل', stock: 0, change: 'NEW' }),
        expect.objectContaining({ row: 2, item_id: 'i-upd', item_name: 'Door', change: 'UPDATE', current_stock: 3 }),
      ]);
      expect(prisma.supplierListing.create).not.toHaveBeenCalled();
      expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    });

    it('reports unknown items and bad values with the import error codes', async () => {
      mockCatalog({ items: [{ id: 'i1', name: 'One' }] });

      const res = await service.quickEdit(
        'u1',
        [
          { itemId: 'gone', supplierPrice: 10, stock: 1 },
          { itemId: 'i1', supplierPrice: 10, stock: 1.5 },
        ],
        true,
      );

      expect(res.rows.map((r) => r.errorCode)).toEqual(['ITEM_NOT_FOUND', 'INVALID_STOCK']);
    });

    it('commit writes through the import path, audited as QUICK_EDIT', async () => {
      mockCatalog({
        items: [{ id: 'i-dev', name: 'Deviant' }],
        market: [{ itemId: 'i-dev', supplierPrice: 100 }],
      });
      prisma.supplierListing.create.mockResolvedValue({ id: 'l-dev' });

      const res = await service.quickEdit('u1', [{ itemId: 'i-dev', supplierPrice: 500, stock: 2 }]);

      expect(res).toEqual(expect.objectContaining({ created: 1, updated: 0, flagged: 1, errors: [] }));
      expect(prisma.supplierListing.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ supplierId: 'tp1', status: 'PENDING_REVIEW', supplierPrice: 500, stock: 2 }),
      });
      expect(prisma.listingPriceHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ source: 'QUICK_EDIT', verdict: 'REVIEW', newPrice: 500 }),
      });
      const calls = notifications.create.mock.calls.map((c) => c[0]);
      expect(calls).toHaveLength(2);
      expect(calls.every((c) => c.metadata.source === 'QUICK_EDIT')).toBe(true);
    });
  });

  describe('exportCatalogToExcel', () => {
    it('lists every active item (plus hidden ones the supplier lists) with Arabic names, own price/stock pre-filled', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      (excel as any).exportCatalogSheet = jest.fn().mockReturnValue(Buffer.from('xlsx'));
      prisma.item.findMany.mockResolvedValue([
        { id: 'i1', name: 'Motor', nameAr: 'موتور', supplierListings: [{ supplierPrice: 500, stock: 3 }] },
        { id: 'i2', name: 'Rope', nameAr: null, supplierListings: [] },
      ]);

      await service.exportCatalogToExcel('u1');

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { OR: [{ isActive: true }, { supplierListings: { some: { supplierId: 'tp1' } } }] },
        }),
      );
      expect((excel as any).exportCatalogSheet).toHaveBeenCalledWith([
        { item_id: 'i1', item_name: 'موتور', supplier_price: 500, stock: 3 },
        { item_id: 'i2', item_name: 'Rope', supplier_price: null, stock: null },
      ]);
    });

    it('forbids non-traders', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.exportCatalogToExcel('u2')).rejects.toBeInstanceOf(ForbiddenException);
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

  describe('getPriceHistory', () => {
    it('returns own listing audit trail newest first', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', supplierId: 'tp1' });
      prisma.listingPriceHistory.findMany.mockResolvedValue([{ id: 'h1' }]);

      const res = await service.getPriceHistory('u1', 'l1');

      expect(prisma.listingPriceHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { listingId: 'l1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(res).toEqual([{ id: 'h1' }]);
    });

    it("403s on another supplier's listing", async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l9', supplierId: 'OTHER' });

      await expect(service.getPriceHistory('u1', 'l9')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.listingPriceHistory.findMany).not.toHaveBeenCalled();
    });
  });

  describe('priceHistory', () => {
    it('returns the audit trail for an own listing, newest first', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', supplierId: 'tp1' });
      prisma.listingPriceHistory.findMany.mockResolvedValue([{ id: 'h1' }]);

      const res = await service.getPriceHistory('u1', 'l1');

      expect(prisma.listingPriceHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { listingId: 'l1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(res).toEqual([{ id: 'h1' }]);
    });

    it("403s on another supplier's listing", async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l9', supplierId: 'OTHER' });
      await expect(service.getPriceHistory('u1', 'l9')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.listingPriceHistory.findMany).not.toHaveBeenCalled();
    });
  });

  describe('priceHistory', () => {
    it("returns the audit trail for the supplier's own listing, newest first", async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l1', supplierId: 'tp1' });
      prisma.listingPriceHistory.findMany.mockResolvedValue([{ id: 'h1' }]);

      const res = await service.getPriceHistory('u1', 'l1');

      expect(prisma.listingPriceHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { listingId: 'l1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(res).toEqual([{ id: 'h1' }]);
    });

    it("403s on another supplier's listing", async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.supplierListing.findUnique.mockResolvedValue({ id: 'l9', supplierId: 'OTHER' });
      await expect(service.getPriceHistory('u1', 'l9')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.listingPriceHistory.findMany).not.toHaveBeenCalled();
    });
  });

  describe('price deviation guard', () => {
    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'Motor' });
    });

    describe('on create', () => {
      beforeEach(() => {
        prisma.supplierListing.findUnique.mockResolvedValue(null); // no duplicate
      });

      it('forces PENDING_REVIEW and notifies admin + supplier when price deviates >50% from market median', async () => {
        prisma.supplierListing.findMany.mockResolvedValue([
          { supplierPrice: 10000 },
          { supplierPrice: 9000 },
        ]);
        prisma.supplierListing.create.mockResolvedValue({ id: 'l1', status: 'PENDING_REVIEW' });

        const res = await service.create('u1', {
          itemId: 'i1',
          supplierPrice: 10,
          stock: 1,
          leadTimeDays: 0,
        });

        expect(prisma.supplierListing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ status: 'PENDING_REVIEW' }),
          }),
        );
        expect(res.priceGuard).toEqual(
          expect.objectContaining({ verdict: 'REVIEW', basis: 'MARKET_MEDIAN' }),
        );

        const calls = notifications.create.mock.calls.map((c) => c[0]);
        expect(calls).toHaveLength(2);
        // supplier notification (traderId set) + admin notification (no userId/traderId)
        expect(calls.some((c) => c.type === 'LISTING_PRICE_FLAGGED' && c.traderId === 'tp1')).toBe(true);
        expect(calls.some((c) => c.type === 'LISTING_PRICE_FLAGGED' && !c.traderId && !c.userId)).toBe(true);
      });

      it('records an audit row with null oldPrice and the verdict', async () => {
        prisma.supplierListing.findMany.mockResolvedValue([{ supplierPrice: 9500 }]);
        prisma.supplierListing.create.mockResolvedValue({ id: 'l1', status: 'PENDING_REVIEW' });

        await service.create('u1', { itemId: 'i1', supplierPrice: 10, stock: 1, leadTimeDays: 0 });

        expect(prisma.listingPriceHistory.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            listingId: 'l1',
            itemId: 'i1',
            supplierId: 'tp1',
            changedById: 'u1',
            source: 'MANUAL',
            oldPrice: null,
            newPrice: 10,
            verdict: 'REVIEW',
          }),
        });
      });

      it('activates with a WARN verdict in the response (no notifications) for 25-50% deviation', async () => {
        prisma.supplierListing.findMany.mockResolvedValue([{ supplierPrice: 100 }]);
        prisma.supplierListing.create.mockResolvedValue({ id: 'l1', status: 'ACTIVE' });

        const res = await service.create('u1', {
          itemId: 'i1',
          supplierPrice: 140,
          stock: 1,
          leadTimeDays: 0,
        });

        expect(prisma.supplierListing.create).toHaveBeenCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE' }) }),
        );
        expect(res.priceGuard.verdict).toBe('WARN');
        expect(notifications.create).not.toHaveBeenCalled();
      });

      it('stays OK with no market and no history (first listing ever)', async () => {
        prisma.supplierListing.create.mockResolvedValue({ id: 'l1', status: 'ACTIVE' });

        const res = await service.create('u1', {
          itemId: 'i1',
          supplierPrice: 123,
          stock: 1,
          leadTimeDays: 0,
        });

        expect(res.priceGuard).toEqual(
          expect.objectContaining({ verdict: 'OK', basis: 'NONE' }),
        );
        expect(notifications.create).not.toHaveBeenCalled();
      });
    });

    describe('on update', () => {
      const OWN_LISTING = {
        id: 'l1',
        supplierId: 'tp1',
        itemId: 'i1',
        supplierPrice: 100,
        status: 'ACTIVE',
      };

      beforeEach(() => {
        prisma.supplierListing.findUnique.mockResolvedValue(OWN_LISTING);
        prisma.supplierListing.findUniqueOrThrow.mockResolvedValue({ id: 'l1' });
      });

      it('forces PENDING_REVIEW when the new price deviates >60% from own last price (no market)', async () => {
        const res = await service.update('u1', 'l1', { supplierPrice: 300 });

        const arg = prisma.supplierListing.updateMany.mock.calls[0][0];
        expect(arg.data.supplierPrice).toBe(300);
        expect(arg.data.status).toBe('PENDING_REVIEW');
        expect(res.priceGuard).toEqual(
          expect.objectContaining({ verdict: 'REVIEW', basis: 'OWN_LAST', referencePrice: 100 }),
        );
        expect(prisma.listingPriceHistory.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ oldPrice: 100, newPrice: 300, verdict: 'REVIEW' }),
        });
        expect(notifications.create).toHaveBeenCalledTimes(2);
      });

      it('prefers the market median over own last price when other suppliers exist', async () => {
        prisma.supplierListing.findMany.mockResolvedValue([{ supplierPrice: 290 }]);

        const res = await service.update('u1', 'l1', { supplierPrice: 300 });

        expect(res.priceGuard.basis).toBe('MARKET_MEDIAN');
        expect(res.priceGuard.verdict).toBe('OK');
        expect(prisma.supplierListing.updateMany.mock.calls[0][0].data.status).toBeUndefined();
      });

      it('skips the guard and audit when the price did not change', async () => {
        await service.update('u1', 'l1', { supplierPrice: 100, stock: 9 });

        expect(prisma.listingPriceHistory.create).not.toHaveBeenCalled();
        expect(notifications.create).not.toHaveBeenCalled();
        const arg = prisma.supplierListing.updateMany.mock.calls[0][0];
        expect(arg.data.status).toBeUndefined();
      });

      it('skips the guard when the price is not in the dto', async () => {
        await service.update('u1', 'l1', { stock: 3 });
        expect(prisma.listingPriceHistory.create).not.toHaveBeenCalled();
      });

      it('price history names the team member who changed the price; the owner by default', async () => {
        await service.update('u1', 'l1', { supplierPrice: 120 }, 'member-1');
        expect(prisma.listingPriceHistory.create.mock.calls[0][0].data.changedById).toBe('member-1');
        prisma.listingPriceHistory.create.mockClear();
        await service.update('u1', 'l1', { supplierPrice: 130 });
        expect(prisma.listingPriceHistory.create.mock.calls[0][0].data.changedById).toBe('u1');
      });
    });
  });
});
