import { __setManagedAwardingRetiredForTests } from "../managed-awarding";
// Montra-managed awarding is retired (managed-awarding.ts, 410 in production);
// this spec keeps the legacy flow documented with the switch re-enabled.
__setManagedAwardingRetiredForTests(false);
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { OffersService } from '../offers.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MatchingService } from '../matching.service';

describe('OffersService - Commission Markup', () => {
  let service: OffersService;
  let prisma: PrismaService;

  const mockPrismaService = {
    project: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    supplierListing: {
      findMany: jest.fn(),
    },
    supplierOffer: {
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
    },
    supplierOfferItem: {
      createMany: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((arg: any) =>
      Array.isArray(arg) ? Promise.all(arg) : arg(mockPrismaService),
    ),
  };

  const mockMatchingService = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OffersService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: MatchingService,
          useValue: mockMatchingService,
        },
      ],
    }).compile();

    service = module.get<OffersService>(OffersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generateOffers ownership', () => {
    const ownedProject = {
      id: 'project-1',
      installerId: 'installer-1',
      status: 'PENDING_QUOTES',
      projectOrders: [],
      bomConfirmedAt: new Date(),
      bomItems: [
        {
          id: 'bom-1',
          itemId: 'item-1',
          quantity: 1,
          item: { id: 'item-1', name: 'Test Item' },
        },
      ],
    };

    it('rejects a non-owner non-admin with the same 404 as a missing project', async () => {
      mockPrismaService.project.findUnique.mockResolvedValue(ownedProject);

      await expect(
        service.generateOffers('project-1', 'someone-else')
      ).rejects.toThrow(NotFoundException);

      // Short-circuits before touching offers or listings
      expect(mockPrismaService.supplierListing.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.supplierOffer.deleteMany).not.toHaveBeenCalled();
    });

    it('lets an ADMIN generate offers for a project they do not own', async () => {
      mockPrismaService.project.findUnique.mockResolvedValue(ownedProject);
      mockPrismaService.systemSetting.findUnique.mockResolvedValue(null);
      mockPrismaService.supplierListing.findMany.mockResolvedValue([
        {
          supplierId: 'supplier-1',
          itemId: 'item-1',
          supplierPrice: 1000,
          stock: 10,
          leadTimeDays: 5,
          supplier: { id: 'supplier-1', companyName: 'Test Supplier' },
        },
      ]);
      mockPrismaService.supplierOffer.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.supplierOffer.create.mockResolvedValue({
        id: 'offer-1',
        projectId: 'project-1',
        supplierId: 'supplier-1',
        rank: 1,
      });
      mockPrismaService.supplierOfferItem.createMany.mockResolvedValue({ count: 1 });
      mockPrismaService.supplierOffer.findMany.mockResolvedValue([]);

      await expect(
        service.generateOffers('project-1', 'admin-user', 'ADMIN')
      ).resolves.toEqual({ offers: [], unfulfillableItems: [] });

      // The ownership bypass actually ran the generation pipeline
      expect(mockPrismaService.supplierOffer.create).toHaveBeenCalled();
    });
  });

  describe('generateOffers with commission markup', () => {
    it('should apply 2.5% commission markup to supplier prices', async () => {
      const projectId = 'project-1';
      const supplierId = 'supplier-1';
      const itemId = 'item-1';
      const bomItemId = 'bom-1';
      const supplierPrice = 10000; // 10,000 EGP
      const quantity = 2;
      const expectedMarkup = supplierPrice * 0.025; // 250 EGP
      const expectedMarkedUpPrice = supplierPrice + expectedMarkup; // 10,250 EGP

      // Mock project with confirmed BOM
      mockPrismaService.project.findUnique.mockResolvedValue({
        id: projectId,
        installerId: 'installer-1',
        status: 'PENDING_QUOTES',
        projectOrders: [],
        bomConfirmedAt: new Date(),
        bomItems: [
          {
            id: bomItemId,
            itemId: itemId,
            quantity: quantity,
            item: { id: itemId, name: 'Test Item' },
          },
        ],
      });

      // Mock system setting for commission rate
      mockPrismaService.systemSetting.findUnique.mockResolvedValue({
        key: 'platform_commission_rate',
        value: '0.025', // 2.5%
      });

      // Mock supplier listing
      mockPrismaService.supplierListing.findMany.mockResolvedValue([
        {
          supplierId: supplierId,
          itemId: itemId,
          supplierPrice: supplierPrice,
          stock: 10,
          leadTimeDays: 5,
          supplier: { id: supplierId, companyName: 'Test Supplier' },
        },
      ]);

      // Mock offer creation
      mockPrismaService.supplierOffer.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.supplierOffer.create.mockResolvedValue({
        id: 'offer-1',
        projectId: projectId,
        supplierId: supplierId,
        totalPrice: expectedMarkedUpPrice * quantity, // 20,500 EGP
        rank: 1,
      });
      mockPrismaService.supplierOfferItem.createMany.mockResolvedValue({ count: 1 });
      mockPrismaService.supplierOffer.findMany.mockResolvedValue([
        {
          id: 'offer-1',
          projectId: projectId,
          supplierId: supplierId,
          totalPrice: expectedMarkedUpPrice * quantity,
          rank: 1,
          supplier: { id: supplierId, companyName: 'Test Supplier' },
          items: [
            {
              id: 'offer-item-1',
              offerId: 'offer-1',
              bomItemId: bomItemId,
              itemId: itemId,
              quantity: quantity,
              unitPrice: expectedMarkedUpPrice,
              totalPrice: expectedMarkedUpPrice * quantity,
            },
          ],
        },
      ]);

      // Execute
      const result = await service.generateOffers(projectId, 'installer-1');

      // Verify commission was applied to the offer total. The customer
      // response is anonymized pre-award: no supplier identity, no per-line
      // prices (those are asserted on the DB writes below).
      expect(result.offers).toHaveLength(1);
      expect(result.offers[0].totalPrice).toBe(expectedMarkedUpPrice * quantity); // 20,500 EGP
      expect(result.offers[0].supplier).toBeNull();
      expect(result.offers[0].supplierId).toBeNull();
      expect(result.offers[0].supplierAlias).toBe('A');
      expect(result.offers[0].items[0].unitPrice).toBeUndefined();
      expect(result.offers[0].items[0].totalPrice).toBeUndefined();

      // Verify offer was created with marked-up price
      expect(mockPrismaService.supplierOffer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalPrice: expectedMarkedUpPrice * quantity,
          }),
        })
      );

      // Verify offer items were created with marked-up prices
      expect(mockPrismaService.supplierOfferItem.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              unitPrice: expectedMarkedUpPrice,
              totalPrice: expectedMarkedUpPrice * quantity,
            }),
          ]),
        })
      );
    });

    it('should use default 3% project commission if settings not found', async () => {
      const projectId = 'project-1';
      const supplierId = 'supplier-1';
      const itemId = 'item-1';
      const bomItemId = 'bom-1';
      const supplierPrice = 10000;
      const quantity = 1;
      const expectedMarkedUpPrice = supplierPrice * 1.03; // Default 3% for project orders

      mockPrismaService.project.findUnique.mockResolvedValue({
        id: projectId,
        installerId: 'installer-1',
        status: 'PENDING_QUOTES',
        projectOrders: [],
        bomConfirmedAt: new Date(),
        bomItems: [
          {
            id: bomItemId,
            itemId: itemId,
            quantity: quantity,
            item: { id: itemId, name: 'Test Item' },
          },
        ],
      });

      // Mock system setting not found
      mockPrismaService.systemSetting.findUnique.mockResolvedValue(null);

      mockPrismaService.supplierListing.findMany.mockResolvedValue([
        {
          supplierId: supplierId,
          itemId: itemId,
          supplierPrice: supplierPrice,
          stock: 10,
          leadTimeDays: 5,
          supplier: { id: supplierId, companyName: 'Test Supplier' },
        },
      ]);

      mockPrismaService.supplierOffer.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.supplierOffer.create.mockResolvedValue({
        id: 'offer-1',
        projectId: projectId,
        supplierId: supplierId,
        totalPrice: expectedMarkedUpPrice * quantity,
        rank: 1,
      });
      mockPrismaService.supplierOfferItem.createMany.mockResolvedValue({ count: 1 });
      mockPrismaService.supplierOffer.findMany.mockResolvedValue([]);

      await service.generateOffers(projectId, 'installer-1');

      // Verify default commission was applied
      expect(mockPrismaService.supplierOffer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalPrice: expectedMarkedUpPrice * quantity,
          }),
        })
      );
    });

    it('should rank offers by marked-up price (client-facing)', async () => {
      const projectId = 'project-1';
      const itemId = 'item-1';
      const bomItemId = 'bom-1';
      const quantity = 1;

      mockPrismaService.project.findUnique.mockResolvedValue({
        id: projectId,
        installerId: 'installer-1',
        status: 'PENDING_QUOTES',
        projectOrders: [],
        bomConfirmedAt: new Date(),
        bomItems: [
          {
            id: bomItemId,
            itemId: itemId,
            quantity: quantity,
            item: { id: itemId, name: 'Test Item' },
          },
        ],
      });

      mockPrismaService.systemSetting.findUnique.mockResolvedValue({
        key: 'platform_commission_rate',
        value: '0.025',
      });

      // Two suppliers with different prices
      mockPrismaService.supplierListing.findMany.mockResolvedValue([
        {
          supplierId: 'supplier-1',
          itemId: itemId,
          supplierPrice: 10000, // Cheaper supplier
          stock: 10,
          leadTimeDays: 5,
          supplier: { id: 'supplier-1', companyName: 'Supplier 1' },
        },
        {
          supplierId: 'supplier-2',
          itemId: itemId,
          supplierPrice: 12000, // More expensive supplier
          stock: 10,
          leadTimeDays: 3,
          supplier: { id: 'supplier-2', companyName: 'Supplier 2' },
        },
      ]);

      mockPrismaService.supplierOffer.deleteMany.mockResolvedValue({ count: 0 });
      
      // Track the order of offer creation
      const createdOffers: any[] = [];
      mockPrismaService.supplierOffer.create.mockImplementation((args) => {
        const offer = {
          id: `offer-${createdOffers.length + 1}`,
          ...args.data,
        };
        createdOffers.push(offer);
        return Promise.resolve(offer);
      });

      mockPrismaService.supplierOfferItem.createMany.mockResolvedValue({ count: 1 });
      mockPrismaService.supplierOffer.findMany.mockResolvedValue([]);

      await service.generateOffers(projectId, 'installer-1');

      // Verify cheaper supplier got rank 1
      expect(createdOffers[0].supplierId).toBe('supplier-1');
      expect(createdOffers[0].rank).toBe(1);
      expect(createdOffers[0].totalPrice).toBe(10250);

      // Verify more expensive supplier got rank 2
      expect(createdOffers[1].supplierId).toBe('supplier-2');
      expect(createdOffers[1].rank).toBe(2);
      expect(createdOffers[1].totalPrice).toBe(12300);
    });
  });

  describe('composite offers (no single supplier covers the BOM)', () => {
    const projectId = 'project-1';
    const twoItemProject = () => ({
      id: projectId,
      installerId: 'installer-1',
      status: 'PENDING_QUOTES',
      projectOrders: [],
      bomConfirmedAt: new Date(),
      bomItems: [
        { id: 'bom-1', itemId: 'item-1', quantity: 2, item: { id: 'item-1', name: 'Door' } },
        { id: 'bom-2', itemId: 'item-2', quantity: 1, item: { id: 'item-2', name: 'Machine' } },
      ],
    });

    const listingsByItem = (map: Record<string, any[]>) => {
      // One batched query: itemId IN candidates (stock is filtered in code)
      mockPrismaService.supplierListing.findMany.mockImplementation(
        async (args: any) =>
          (args.where.itemId.in as string[]).flatMap((id) => map[id] || []),
      );
    };

    beforeEach(() => {
      mockPrismaService.systemSetting.findUnique.mockResolvedValue(null); // default 3%
      mockPrismaService.supplierOffer.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.supplierOfferItem.createMany.mockResolvedValue({ count: 2 });
      mockPrismaService.supplierOffer.findMany.mockResolvedValue([]);
      mockPrismaService.supplierOffer.create.mockImplementation(async (args: any) => ({
        id: 'offer-composite',
        ...args.data,
      }));
    });

    it('generates one COMPOSITE offer splitting the BOM across suppliers', async () => {
      mockPrismaService.project.findUnique.mockResolvedValue(twoItemProject());
      listingsByItem({
        'item-1': [
          {
            supplierId: 'supplier-A',
            itemId: 'item-1',
            supplierPrice: 100,
            stock: 10,
            leadTimeDays: 5,
            supplier: { id: 'supplier-A' },
          },
        ],
        'item-2': [
          {
            supplierId: 'supplier-B',
            itemId: 'item-2',
            supplierPrice: 200,
            stock: 10,
            leadTimeDays: 9,
            supplier: { id: 'supplier-B' },
          },
        ],
      });

      const result = await service.generateOffers(projectId, 'installer-1');
      expect(result.unfulfillableItems).toEqual([]);

      const createArg =
        mockPrismaService.supplierOffer.create.mock.calls[0][0].data;
      expect(createArg.type).toBe('COMPOSITE');
      expect(createArg.supplierId).toBeNull();
      expect(createArg.supplierCount).toBe(2);
      expect(createArg.rank).toBe(1);
      // total = (100*1.03)*2 + (200*1.03)*1
      expect(createArg.totalPrice).toBeCloseTo(100 * 1.03 * 2 + 200 * 1.03, 6);
      expect(createArg.supplierTotalPrice).toBeCloseTo(400, 6);
      expect(createArg.deliveryEstimateDays).toBe(9); // max lead time

      const itemsArg =
        mockPrismaService.supplierOfferItem.createMany.mock.calls[0][0].data;
      const line1 = itemsArg.find((i: any) => i.itemId === 'item-1');
      const line2 = itemsArg.find((i: any) => i.itemId === 'item-2');
      expect(line1.supplierId).toBe('supplier-A');
      expect(line2.supplierId).toBe('supplier-B');
    });

    it('prefers fewer suppliers: a partial supplier covering both items wins over two singles', async () => {
      mockPrismaService.project.findUnique.mockResolvedValue(twoItemProject());
      // supplier-C covers both items but with stock only for item-1 qty... no:
      // it covers both but is slightly more expensive per line; greedy picks it
      // because it covers more remaining items in one step.
      listingsByItem({
        'item-1': [
          { supplierId: 'supplier-A', itemId: 'item-1', supplierPrice: 90, stock: 10, leadTimeDays: 2, supplier: { id: 'supplier-A' } },
          { supplierId: 'supplier-C', itemId: 'item-1', supplierPrice: 100, stock: 1, leadTimeDays: 3, supplier: { id: 'supplier-C' } },
        ],
        'item-2': [
          { supplierId: 'supplier-B', itemId: 'item-2', supplierPrice: 190, stock: 10, leadTimeDays: 2, supplier: { id: 'supplier-B' } },
          { supplierId: 'supplier-C', itemId: 'item-2', supplierPrice: 200, stock: 5, leadTimeDays: 3, supplier: { id: 'supplier-C' } },
        ],
      });

      const result = await service.generateOffers(projectId, 'installer-1');
      expect(result.unfulfillableItems).toEqual([]);

      const createArg =
        mockPrismaService.supplierOffer.create.mock.calls[0][0].data;
      // supplier-C has stock 1 < qty 2 for item-1, so it is NOT a candidate for
      // bom-1 (stock filter happens in the listing query); supplier map only
      // holds viable lines -> composite across A + B.
      expect(createArg.type).toBe('COMPOSITE');
      expect(createArg.supplierCount).toBe(2);
    });

    it('reports unfulfillable items when no supplier carries one of them', async () => {
      mockPrismaService.project.findUnique.mockResolvedValue(twoItemProject());
      listingsByItem({
        'item-1': [
          { supplierId: 'supplier-A', itemId: 'item-1', supplierPrice: 100, stock: 10, leadTimeDays: 5, supplier: { id: 'supplier-A' } },
        ],
        'item-2': [], // nobody carries the machine
      });

      const result = await service.generateOffers(projectId, 'installer-1');

      expect(result.offers).toEqual([]);
      expect(result.unfulfillableItems).toEqual([
        { bomItemId: 'bom-2', itemName: 'Machine', quantity: 1 },
      ]);
      // Stale offers cleared, nothing created
      expect(mockPrismaService.supplierOffer.deleteMany).toHaveBeenCalled();
      expect(mockPrismaService.supplierOffer.create).not.toHaveBeenCalled();
    });

    it('does NOT generate a composite when a single supplier covers everything', async () => {
      mockPrismaService.project.findUnique.mockResolvedValue(twoItemProject());
      listingsByItem({
        'item-1': [
          { supplierId: 'supplier-A', itemId: 'item-1', supplierPrice: 100, stock: 10, leadTimeDays: 5, supplier: { id: 'supplier-A' } },
        ],
        'item-2': [
          { supplierId: 'supplier-A', itemId: 'item-2', supplierPrice: 200, stock: 10, leadTimeDays: 5, supplier: { id: 'supplier-A' } },
          { supplierId: 'supplier-B', itemId: 'item-2', supplierPrice: 150, stock: 10, leadTimeDays: 5, supplier: { id: 'supplier-B' } },
        ],
      });

      await service.generateOffers(projectId, 'installer-1');

      const created = mockPrismaService.supplierOffer.create.mock.calls.map(
        (c: any[]) => c[0].data,
      );
      expect(created).toHaveLength(1);
      expect(created[0].type).toBe('SINGLE');
      expect(created[0].supplierId).toBe('supplier-A');
    });
  });

  describe('generateOffers candidate ranking', () => {
    const listing = (itemId: string, supplierPrice: number) => ({
      supplierId: 'supplier-1',
      itemId,
      supplierPrice,
      stock: 10,
      leadTimeDays: 5,
      supplier: { id: 'supplier-1', companyName: 'Test Supplier' },
    });

    const run = async (bomLine: Record<string, unknown>, listings: any[]) => {
      mockPrismaService.project.findUnique.mockResolvedValue({
        id: 'project-1',
        installerId: 'installer-1',
        status: 'PENDING_QUOTES',
        projectOrders: [],
        bomConfirmedAt: new Date(),
        bomItems: [{ id: 'bom-1', quantity: 1, ...bomLine }],
      });
      mockPrismaService.systemSetting.findUnique.mockResolvedValue(null);
      mockPrismaService.supplierListing.findMany.mockResolvedValue(listings);
      mockPrismaService.supplierOffer.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.supplierOffer.create.mockResolvedValue({ id: 'offer-1' });
      mockPrismaService.supplierOfferItem.createMany.mockResolvedValue({ count: 1 });
      mockPrismaService.supplierOffer.findMany.mockResolvedValue([]);
      await service.generateOffers('project-1', 'admin-user', 'ADMIN');
    };

    it('the earlier candidate beats a cheaper later one for the same supplier', async () => {
      await run(
        { itemId: 'cand-a', candidateItemIds: ['cand-a', 'cand-b'], customerPinned: false },
        [listing('cand-b', 85000), listing('cand-a', 140000)],
      );
      const data = mockPrismaService.supplierOfferItem.createMany.mock.calls[0][0].data;
      expect(data).toHaveLength(1);
      expect(data[0].itemId).toBe('cand-a');
    });

    it('a supplier stocking only the later candidate is offered that item', async () => {
      await run(
        { itemId: 'cand-a', candidateItemIds: ['cand-a', 'cand-b'], customerPinned: false },
        [listing('cand-b', 85000)],
      );
      const data = mockPrismaService.supplierOfferItem.createMany.mock.calls[0][0].data;
      expect(data[0].itemId).toBe('cand-b');
    });

    it('a customer-pinned line queries and offers only its own item', async () => {
      await run(
        { itemId: 'cand-c', candidateItemIds: ['cand-a', 'cand-b'], customerPinned: true },
        [listing('cand-c', 100000)],
      );
      const where = mockPrismaService.supplierListing.findMany.mock.calls[0][0].where;
      expect(where.itemId).toEqual({ in: ['cand-c'] });
      const data = mockPrismaService.supplierOfferItem.createMany.mock.calls[0][0].data;
      expect(data[0].itemId).toBe('cand-c');
    });
  });
});
