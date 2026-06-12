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
    },
    supplierListing: {
      findMany: jest.fn(),
    },
    supplierOffer: {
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
      projectOrderId: null,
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
      ).resolves.toEqual([]);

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
        projectOrderId: null,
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

      // Verify commission was applied
      expect(result).toHaveLength(1);
      expect(result[0].totalPrice).toBe(expectedMarkedUpPrice * quantity); // 20,500 EGP
      expect(result[0].items[0].unitPrice).toBe(expectedMarkedUpPrice); // 10,250 EGP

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
        projectOrderId: null,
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
        projectOrderId: null,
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
      expect(createdOffers[0].totalPrice).toBe(10000 * 1.025); // 10,250

      // Verify more expensive supplier got rank 2
      expect(createdOffers[1].supplierId).toBe('supplier-2');
      expect(createdOffers[1].rank).toBe(2);
      expect(createdOffers[1].totalPrice).toBe(12000 * 1.025); // 12,300
    });
  });
});
