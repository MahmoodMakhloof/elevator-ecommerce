import { __setManagedAwardingRetiredForTests } from "./managed-awarding";
// Montra-managed awarding is retired (managed-awarding.ts, 410 in production);
// this spec keeps the legacy flow documented with the switch re-enabled.
__setManagedAwardingRetiredForTests(false);
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { PrismaService } from '../prisma/prisma.service';
import { MatchingService } from './matching.service';
import { OffersService } from './offers.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for ProjectsService branches that are hard or impossible to
 * reach over HTTP (inactive-user guard short-circuits at the JWT strategy,
 * formula-evaluator edge cases, commission fallbacks in acceptOffer).
 */
describe('ProjectsService', () => {
  let service: ProjectsService;
  let prisma: MockPrisma;

  const matchingService = {
    matchItemsToBomItem: jest.fn(),
  };

  const offersService = {
    generateOffers: jest.fn(),
  };

  const baseSpecDto = {
    capacityKg: 630,
    speedMps: 1.0,
    stops: 6,
    doorType: 'AUTOMATIC',
    machineType: 'GEARLESS',
    controlType: 'MICROPROCESSOR',
  } as any;

  const createDto = (over: Record<string, any> = {}) =>
    ({
      name: 'P',
      buildingsCount: 1,
      floorsPerBuilding: 6,
      elevatorsCount: 2,
      spec: baseSpecDto,
      ...over,
    }) as any;

  const projectRow = (over: Record<string, any> = {}) => ({
    id: 'proj-1',
    installerId: 'user-1',
    patternId: null,
    name: 'P',
    buildingsCount: 1,
    floorsPerBuilding: 6,
    elevatorsCount: 2,
    status: 'DRAFT',
    bomConfirmedAt: null,
    ...over,
  });

  const specRow = (over: Record<string, any> = {}) => ({
    id: 'spec-1',
    projectId: 'proj-1',
    elevatorIndex: 0,
    capacityKg: 630,
    speedMps: 1.0,
    stops: 6,
    doorType: 'AUTOMATIC',
    doorOriginPreference: 'EGYPT',
    machineType: 'GEARLESS',
    machineOriginPreference: null,
    controlType: 'MICROPROCESSOR',
    cabinType: null,
    ...over,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = createMockPrisma([
      'user',
      'project',
      'projectSpecification',
      'billOfMaterialItem',
      'item',
      'bomPattern',
      'supplierOffer',
      'supplierListing',
      'projectOrder',
      'systemSetting',
      'projectQuote',
    ]);

    // acceptOffer now resolves the caller-supplied offerId from the
    // PUBLISHED ProjectQuote instead of taking it as a parameter (2026-09-20
    // supplier-anonymity plan). Default to a quote for 'offer-1' so the
    // existing acceptOffer tests below keep working unchanged; tests that
    // need a different offer override this per-test.
    // customerPrice matches offerRow().totalPrice (500) below so the
    // published-price billing (acceptOffer scales lines to
    // quote.customerPrice) is a no-op ratio of 1 for these tests — they are
    // not testing that scaling, just the surrounding guards/flow. The
    // dedicated "bills the published quote price" tests below use a
    // customerPrice that differs from the offer's own total.
    prisma.projectQuote.findFirst.mockResolvedValue({
      id: 'pq-1',
      projectId: 'proj-1',
      offerId: 'offer-1',
      customerPrice: 500,
      status: 'PUBLISHED',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: PrismaService, useValue: prisma },
        { provide: MatchingService, useValue: matchingService },
        { provide: OffersService, useValue: offersService },
      ],
    }).compile();

    service = module.get(ProjectsService);
  });

  // ---------------- create ----------------

  describe('create', () => {
    it('forbids creation when the user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.create('ghost', createDto())).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('forbids creation when the user is deactivated', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', isActive: false });
      await expect(service.create('user-1', createDto())).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('forbids creation for supplier roles (traders must not see both sides of the RFQ)', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', isActive: true, role: 'TRADER' });
      await expect(service.create('user-1', createDto())).rejects.toThrow(
        ForbiddenException,
      );
    });

    const arrangeCreate = (project: any, spec: any, pattern: any) => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', isActive: true, role: 'CUSTOMER' });
      prisma.project.create.mockResolvedValue(project);
      prisma.projectSpecification.create.mockResolvedValue(spec);
      prisma.bomPattern.findUnique.mockResolvedValue(pattern);
      prisma.bomPattern.findFirst.mockResolvedValue(pattern);
      prisma.billOfMaterialItem.createMany.mockResolvedValue({ count: 0 });
      prisma.project.findFirst.mockResolvedValue(project); // findOne at the end
    };

    it('generates BOM lines from pattern formulas, rounding fractional quantities', async () => {
      const project = projectRow({ patternId: 'pat-1' });
      const pattern = {
        id: 'pat-1',
        items: [
          {
            bomCategory: 'DOOR',
            label: 'Landing Doors',
            productRole: 'landing-door',
            quantityFormula: 'stops * elevatorsCount', // 12
            unit: 'PCS',
            requiredAttributes: { grade: 'A' },
            itemSelectionRules: null,
            attributesFormula: { floors: '=stops', fixed: 'X' },
          },
          {
            bomCategory: 'RAIL',
            productRole: 'rail',
            quantityFormula: 'stops / 4', // 1.5 -> rounds to 2
            unit: 'M',
          },
          {
            bomCategory: 'CABLE',
            productRole: 'zero',
            quantityFormula: '0', // skipped
            unit: 'M',
          },
          {
            bomCategory: 'ACCESSORY',
            productRole: 'invalid',
            quantityFormula: 'stops *', // throws -> skipped
            unit: 'PCS',
          },
          {
            bomCategory: 'ACCESSORY',
            productRole: 'negative',
            quantityFormula: '-3', // skipped
            unit: 'PCS',
          },
        ],
      };
      arrangeCreate(project, specRow(), pattern);

      await service.create('user-1', createDto({ patternId: 'pat-1' }));

      expect(prisma.billOfMaterialItem.createMany).toHaveBeenCalledTimes(1);
      const rows = prisma.billOfMaterialItem.createMany.mock.calls[0][0].data;
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        category: 'DOOR',
        productRole: 'Landing Doors', // label wins
        quantity: 12,
        requiredAttributes: { grade: 'A', floors: 6, fixed: 'X' },
        itemId: null,
      });
      expect(rows[1]).toMatchObject({ category: 'RAIL', quantity: 2 });
    });

    it('resolves itemId from conditional selection rules, with default fallback', async () => {
      const project = projectRow({ patternId: 'pat-1' });
      const rules = [
        { when: { doorType: 'SEMI_AUTOMATIC' }, useItemId: 'item-semi' },
        { when: { doorType: 'AUTOMATIC' }, useItemId: 'item-auto' },
        { default: true, useItemId: 'item-default' },
      ];
      const mkPattern = () => ({
        id: 'pat-1',
        items: [
          {
            bomCategory: 'DOOR',
            productRole: 'door',
            quantityFormula: '1',
            unit: 'PCS',
            itemSelectionRules: rules,
          },
        ],
      });

      // Condition matches -> rule item
      arrangeCreate(project, specRow({ doorType: 'AUTOMATIC' }), mkPattern());
      await service.create('user-1', createDto({ patternId: 'pat-1' }));
      expect(
        prisma.billOfMaterialItem.createMany.mock.calls[0][0].data[0].itemId,
      ).toBe('item-auto');

      // No condition matches -> default rule
      jest.clearAllMocks();
      arrangeCreate(project, specRow({ doorType: 'CENTER_OPENING' }), mkPattern());
      await service.create('user-1', createDto({ patternId: 'pat-1' }));
      expect(
        prisma.billOfMaterialItem.createMany.mock.calls[0][0].data[0].itemId,
      ).toBe('item-default');
    });

    it('falls back to the highest-priority active pattern when no patternId given', async () => {
      const project = projectRow({ patternId: null });
      const pattern = {
        id: 'pat-active',
        items: [
          {
            bomCategory: 'DOOR',
            productRole: 'door',
            quantityFormula: '1',
            unit: 'PCS',
          },
        ],
      };
      arrangeCreate(project, specRow(), pattern);

      await service.create('user-1', createDto());

      expect(prisma.bomPattern.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isActive: true },
          orderBy: { priority: 'desc' },
        }),
      );
      expect(prisma.billOfMaterialItem.createMany).toHaveBeenCalled();
    });

    it('creates no BOM rows when no pattern exists', async () => {
      arrangeCreate(projectRow(), specRow(), null);
      await service.create('user-1', createDto());
      expect(prisma.billOfMaterialItem.createMany).not.toHaveBeenCalled();
    });
  });

  // ---------------- update ----------------

  describe('update', () => {
    it('404 when the project does not belong to the caller', async () => {
      prisma.project.findFirst.mockResolvedValue(null);
      await expect(
        service.update('proj-1', 'intruder', { name: 'x' } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('spec update rewrites the spec and regenerates the BOM', async () => {
      const project = projectRow();
      prisma.project.findFirst.mockResolvedValue(project);
      prisma.project.update.mockResolvedValue(project);
      prisma.projectSpecification.findFirst.mockResolvedValue(specRow());
      prisma.projectSpecification.update.mockResolvedValue(specRow({ stops: 8 }));
      prisma.billOfMaterialItem.deleteMany.mockResolvedValue({ count: 2 });
      prisma.bomPattern.findFirst.mockResolvedValue(null); // no pattern -> no recreate

      await service.update('proj-1', 'user-1', { spec: baseSpecDto } as any);

      expect(prisma.billOfMaterialItem.deleteMany).toHaveBeenCalledWith({
        where: { projectId: 'proj-1' },
      });
      expect(prisma.projectSpecification.update).toHaveBeenCalled();
    });

    it('a spec change on a QUOTED project supersedes the live quote and reverts to DRAFT under the lock', async () => {
      const project = projectRow({ status: 'QUOTED', bomConfirmedAt: new Date() });
      prisma.project.findFirst.mockResolvedValue({ ...project, _count: { projectOrders: 0 } });
      prisma.project.update.mockResolvedValue(project);
      prisma.projectSpecification.findFirst.mockResolvedValue(specRow());
      prisma.projectSpecification.update.mockResolvedValue(specRow({ stops: 8 }));
      prisma.billOfMaterialItem.deleteMany.mockResolvedValue({ count: 2 });
      prisma.projectOrder.count.mockResolvedValue(0);
      prisma.projectQuote.updateMany.mockResolvedValue({ count: 1 });
      prisma.bomPattern.findFirst.mockResolvedValue(null);

      await service.update('proj-1', 'user-1', { spec: baseSpecDto } as any);

      expect(prisma.$queryRaw).toHaveBeenCalled();
      expect(prisma.projectQuote.updateMany).toHaveBeenCalledWith({
        where: { projectId: 'proj-1', status: 'PUBLISHED' },
        data: { status: 'SUPERSEDED' },
      });
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: null, status: 'DRAFT' },
      });
    });

    it('a spec change refuses (and deletes nothing) once a live order appeared under the lock', async () => {
      const project = projectRow({ status: 'QUOTED', bomConfirmedAt: new Date() });
      prisma.project.findFirst.mockResolvedValue({ ...project, _count: { projectOrders: 0 } });
      prisma.project.update.mockResolvedValue(project);
      prisma.projectSpecification.findFirst.mockResolvedValue(specRow());
      prisma.projectOrder.count.mockResolvedValue(1);

      await expect(
        service.update('proj-1', 'user-1', { spec: baseSpecDto } as any),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.billOfMaterialItem.deleteMany).not.toHaveBeenCalled();
    });
  });

  // ---------------- addBomItem ----------------

  describe('addBomItem', () => {
    const dto = { itemId: 'item-1', quantity: 2, unit: 'PCS' } as any;

    it('404 when project not owned', async () => {
      prisma.project.findFirst.mockResolvedValue(null);
      await expect(service.addBomItem('proj-1', 'u', dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('400 when the project has no specification', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        specifications: [],
      });
      await expect(service.addBomItem('proj-1', 'user-1', dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('400 when the item does not exist', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        specifications: [specRow()],
      });
      prisma.item.findUnique.mockResolvedValue(null);
      await expect(service.addBomItem('proj-1', 'user-1', dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it.each([
      ['Premium Doors', 'DOOR'],
      ['Traction Machines', 'MACHINE'],
      ['Motors & Drives', 'MACHINE'],
      ['Control Panels', 'CONTROLLER'],
      ['Guide Rails', 'RAIL'],
      ['Travelling Cables', 'CABLE'],
      ['Spare Parts', 'ACCESSORY'],
    ])('maps item category "%s" to BOM category %s', async (catName, expected) => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        specifications: [specRow()],
      });
      prisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        name: 'Some Item',
        category: { name: catName },
      });
      prisma.project.update.mockResolvedValue(projectRow());
      prisma.billOfMaterialItem.create.mockResolvedValue({ id: 'bom-1' });

      await service.addBomItem('proj-1', 'user-1', dto);

      expect(prisma.billOfMaterialItem.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            category: expected,
            productRole: 'Some Item', // defaults to item name
          }),
        }),
      );
      // adding always invalidates a previous confirmation, reverting the
      // project to DRAFT (revertToDraft, inside a transaction)
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: null, status: 'DRAFT' },
      });
    });

    it('never creates the BOM item when a concurrent award is detected inside the transaction', async () => {
      // The revert and the BOM item creation share one transaction
      // (revertToDraft's `mutate` callback) so a concurrent award caught by
      // the in-tx re-check rolls back the whole thing, not just the revert.
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        specifications: [specRow()],
        _count: { projectOrders: 0 },
      });
      prisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        name: 'Some Item',
        category: { name: 'Premium Doors' },
      });
      prisma.projectOrder.count.mockResolvedValue(1);

      await expect(service.addBomItem('proj-1', 'user-1', dto)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.billOfMaterialItem.create).not.toHaveBeenCalled();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ---------------- confirm / unconfirm ----------------

  describe('confirmBom', () => {
    it('400 when the BOM is empty', async () => {
      prisma.project.findFirst.mockResolvedValue({ ...projectRow(), bomItems: [] });
      await expect(service.confirmBom('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('stamps bomConfirmedAt, moves to PENDING_QUOTES, and generates offers internally', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        bomItems: [{ id: 'bom-1' }],
      });
      prisma.project.update.mockResolvedValue(projectRow({ status: 'PENDING_QUOTES' }));
      offersService.generateOffers.mockResolvedValue({ offers: [], unfulfillableItems: [] });

      await service.confirmBom('proj-1', 'user-1');

      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: expect.any(Date), status: 'PENDING_QUOTES' },
      });
      expect(offersService.generateOffers).toHaveBeenCalledWith('proj-1', 'user-1');
    });

    it('does not fail BOM confirm when offer generation throws — the project stays in PENDING_QUOTES', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        bomItems: [{ id: 'bom-1' }],
      });
      const confirmed = projectRow({ status: 'PENDING_QUOTES' });
      prisma.project.update.mockResolvedValue(confirmed);
      offersService.generateOffers.mockRejectedValue(new Error('no matching supplier'));

      const result = await service.confirmBom('proj-1', 'user-1');

      expect(result).toEqual(confirmed);
      expect(result.status).toBe('PENDING_QUOTES');
    });

    it('rejects re-confirming an ORDERED project and never touches its status', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'ORDERED', bomConfirmedAt: new Date() }),
        bomItems: [{ id: 'bom-1' }],
        _count: { projectOrders: 1 },
      });

      await expect(service.confirmBom('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.project.update).not.toHaveBeenCalled();
      expect(offersService.generateOffers).not.toHaveBeenCalled();
    });

    it('is idempotent on a QUOTED project — re-confirming an already-confirmed BOM never overwrites status', async () => {
      const quoted = {
        ...projectRow({ status: 'QUOTED', bomConfirmedAt: new Date() }),
        bomItems: [{ id: 'bom-1' }],
        _count: { projectOrders: 0 },
      };
      prisma.project.findFirst.mockResolvedValue(quoted);

      const result = await service.confirmBom('proj-1', 'user-1');

      const { bomItems: _b, _count: _c, ...bare } = quoted;
      expect(result).toEqual(bare);
      expect(result).not.toHaveProperty('bomItems');
      expect(prisma.project.update).not.toHaveBeenCalled();
      expect(offersService.generateOffers).not.toHaveBeenCalled();
    });

    it('never overwrites a non-DRAFT status even if bomConfirmedAt is unexpectedly null', async () => {
      // Defensive branch: only DRAFT -> PENDING_QUOTES is a legal
      // transition here, regardless of bomConfirmedAt.
      const inconsistent = {
        ...projectRow({ status: 'QUOTED', bomConfirmedAt: null }),
        bomItems: [{ id: 'bom-1' }],
        _count: { projectOrders: 0 },
      };
      prisma.project.findFirst.mockResolvedValue(inconsistent);

      const result = await service.confirmBom('proj-1', 'user-1');

      const { bomItems: _b, _count: _c, ...bare } = inconsistent;
      expect(result).toEqual(bare);
      expect(result).not.toHaveProperty('bomItems');
      expect(prisma.project.update).not.toHaveBeenCalled();
      expect(offersService.generateOffers).not.toHaveBeenCalled();
    });
  });

  // ---------------- unconfirmBom ----------------

  describe('unconfirmBom', () => {
    it('moves a PENDING_QUOTES project back to DRAFT', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'PENDING_QUOTES', bomConfirmedAt: new Date() }),
        _count: { projectOrders: 0 },
      });
      prisma.project.update.mockResolvedValue(projectRow({ status: 'DRAFT' }));

      await service.unconfirmBom('proj-1', 'user-1');

      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: null, status: 'DRAFT' },
      });
      // No PUBLISHED quote exists yet at PENDING_QUOTES, but the supersede
      // call still runs — it's a harmless no-op when nothing matches.
      expect(prisma.projectQuote.updateMany).toHaveBeenCalledWith({
        where: { projectId: 'proj-1', status: 'PUBLISHED' },
        data: { status: 'SUPERSEDED' },
      });
    });

    it('moves a QUOTED project back to DRAFT and supersedes its PUBLISHED quote', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'QUOTED', bomConfirmedAt: new Date() }),
        _count: { projectOrders: 0 },
      });
      prisma.project.update.mockResolvedValue(projectRow({ status: 'DRAFT' }));

      await service.unconfirmBom('proj-1', 'user-1');

      // The published quote was priced for the BOM that's about to become
      // stale — supersede it, same status-machine transition
      // ProjectQuotesService.publish() itself uses.
      expect(prisma.projectQuote.updateMany).toHaveBeenCalledWith({
        where: { projectId: 'proj-1', status: 'PUBLISHED' },
        data: { status: 'SUPERSEDED' },
      });
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: null, status: 'DRAFT' },
      });
    });

    it('rejects unconfirming an ORDERED project', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'ORDERED', bomConfirmedAt: new Date() }),
        _count: { projectOrders: 1 },
      });

      await expect(service.unconfirmBom('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.project.update).not.toHaveBeenCalled();
      expect(prisma.projectQuote.updateMany).not.toHaveBeenCalled();
    });

    it('locks the project row, then re-checks live orders, before superseding the quote or reverting it', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'QUOTED', bomConfirmedAt: new Date() }),
        _count: { projectOrders: 0 },
      });

      const order: string[] = [];
      prisma.$queryRaw.mockImplementation(async () => {
        order.push('lock');
        return undefined;
      });
      prisma.projectOrder.count.mockImplementation(async () => {
        order.push('recheck');
        return 0;
      });
      prisma.projectQuote.updateMany.mockImplementation(async () => {
        order.push('supersede');
        return { count: 1 };
      });
      prisma.project.update.mockImplementation(async () => {
        order.push('revert');
        return projectRow({ status: 'DRAFT' });
      });

      await service.unconfirmBom('proj-1', 'user-1');

      expect(order).toEqual(['lock', 'recheck', 'supersede', 'revert']);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('re-checks the award guard after the lock: refuses when a live order appeared after the pre-flight check', async () => {
      // The pre-flight read (unconfirmBom's own project.findFirst, via
      // _count.projectOrders) saw no orders, but a concurrent acceptOffer
      // has awarded the project by the time revertToDraft's transaction
      // acquires the row lock and re-checks — this is exactly the race the
      // lock+re-check closes.
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'PENDING_QUOTES', bomConfirmedAt: new Date() }),
        _count: { projectOrders: 0 },
      });
      prisma.projectOrder.count.mockResolvedValue(1);

      await expect(service.unconfirmBom('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.projectQuote.updateMany).not.toHaveBeenCalled();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ---------------- acceptOffer ----------------

  describe('acceptOffer', () => {
    const confirmedProject = (over: Record<string, any> = {}) => ({
      ...projectRow({ bomConfirmedAt: new Date() }),
      bomItems: [],
      projectOrders: [],
      ...over,
    });

    const offerRow = (over: Record<string, any> = {}) => ({
      id: 'offer-1',
      projectId: 'proj-1',
      supplierId: 'trader-1',
      totalPrice: 500,
      supplierTotalPrice: 400,
      currency: 'EGP',
      items: [
        {
          itemId: 'item-door',
          bomItemId: 'bom-door',
          quantity: 2,
          unitPrice: 125,
          totalPrice: 250,
          supplierUnitPrice: 100,
          supplierTotalPrice: 200,
        },
        {
          itemId: 'item-machine',
          bomItemId: 'bom-machine',
          quantity: 1,
          unitPrice: 250,
          totalPrice: 250,
          supplierUnitPrice: 200,
          supplierTotalPrice: 200,
        },
      ],
      ...over,
    });

    const arrangeAccept = (project: any, offer: any, orderCount = 0) => {
      prisma.project.findFirst.mockResolvedValue(project);
      prisma.project.findUnique.mockResolvedValue(project);
      prisma.supplierOffer.findFirst.mockResolvedValue(offer);
      prisma.projectOrder.count.mockResolvedValue(orderCount);
      // Acceptance-time availability check: by default every requested line
      // has a healthy ACTIVE listing for the queried supplier.
      prisma.supplierListing.findMany.mockImplementation(async (args: any) =>
        (args.where.itemId.in as string[]).map((itemId) => ({
          id: `listing-${itemId}`,
          itemId,
          supplierId: args.where.supplierId,
          status: 'ACTIVE',
          stock: 9999,
        })),
      );
      prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
      let orderSeq = 0;
      prisma.projectOrder.create.mockImplementation(async (args: any) => ({
        id: `po-${++orderSeq}`,
        orderNumber: args.data.orderNumber,
        total: args.data.total,
        currency: args.data.currency,
        status: 'PENDING',
        trader: { id: args.data.traderId, companyName: `Trader ${args.data.traderId}` },
        items: [],
      }));
      prisma.project.update.mockResolvedValue({
        id: 'proj-1',
        status: 'ORDERED',
        assignedTraderId: 'trader-1',
        assignedTrader: null,
        projectOrders: [],
      });
    };

    it('404 when the project is not owned by the caller', async () => {
      prisma.project.findFirst.mockResolvedValue(null);
      await expect(
        service.acceptOffer('proj-1', 'intruder', 'pq-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('400 when the BOM is not confirmed', async () => {
      prisma.project.findFirst.mockResolvedValue(
        confirmedProject({ bomConfirmedAt: null }),
      );
      await expect(
        service.acceptOffer('proj-1', 'user-1', 'pq-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('400 when the project already has an accepted offer', async () => {
      const alreadyAwarded = confirmedProject({ projectOrders: [{ id: 'po-existing' }] });
      prisma.project.findFirst.mockResolvedValue(alreadyAwarded);
      prisma.project.findUnique.mockResolvedValue(alreadyAwarded);
      prisma.supplierOffer.findFirst.mockResolvedValue(offerRow({ id: 'offer-2' }));
      prisma.projectQuote.findFirst.mockResolvedValue({
        id: 'pq-2',
        projectId: 'proj-1',
        offerId: 'offer-2',
        status: 'PUBLISHED',
      });
      await expect(
        service.acceptOffer('proj-1', 'user-1', 'pq-2'),
      ).rejects.toThrow(BadRequestException);
    });

    it('404 when the offer does not belong to the project', async () => {
      prisma.project.findFirst.mockResolvedValue(confirmedProject());
      prisma.supplierOffer.findFirst.mockResolvedValue(null);
      prisma.projectQuote.findFirst.mockResolvedValue({
        id: 'pq-x',
        projectId: 'proj-1',
        offerId: 'foreign-offer',
        status: 'PUBLISHED',
      });
      await expect(
        service.acceptOffer('proj-1', 'user-1', 'pq-x'),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.supplierOffer.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'foreign-offer', projectId: 'proj-1' },
        }),
      );
    });

    it('creates the order with commission = clientTotal - supplierTotal and supplier-priced items', async () => {
      arrangeAccept(confirmedProject(), offerRow(), 41);

      const result = await service.acceptOffer('proj-1', 'user-1', 'pq-1');
      expect(result.success).toBe(true);

      const createArg = prisma.projectOrder.create.mock.calls[0][0].data;
      expect(createArg.total).toBe(500);
      expect(createArg.traderId).toBe('trader-1');
      expect(createArg.commissionAmount).toBeCloseTo(100, 6); // 500 - 400
      expect(createArg.commissionRate).toBeCloseTo(25, 6); // 100/400*100
      expect(createArg.orderNumber).toMatch(
        new RegExp(`^PRJ-${new Date().getFullYear()}-\\d{13}-000-[A-Z0-9]{5}$`),
      );
      // Items persisted at supplier prices, not marked-up client prices
      expect(createArg.items.create).toEqual([
        expect.objectContaining({ itemId: 'item-door', unitPrice: 100, totalPrice: 200 }),
        expect.objectContaining({ itemId: 'item-machine', unitPrice: 200, totalPrice: 200 }),
      ]);

      expect(prisma.project.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'proj-1' },
          data: expect.objectContaining({
            assignedTraderId: 'trader-1',
            status: 'ORDERED',
          }),
        }),
      );
    });

    it('400 when supplier stock changed since the offer was generated', async () => {
      arrangeAccept(confirmedProject(), offerRow());
      // door line asks for qty 2 but only 1 left available (stock - reservedStock)
      prisma.supplierListing.findMany.mockImplementation(async (args: any) =>
        (args.where.itemId.in as string[]).map((itemId) => ({
          id: `listing-${itemId}`,
          itemId,
          supplierId: args.where.supplierId,
          status: 'ACTIVE',
          stock: itemId === 'item-door' ? 5 : 9999,
          reservedStock: itemId === 'item-door' ? 4 : 0,
        })),
      );
      await expect(
        service.acceptOffer('proj-1', 'user-1', 'pq-1'),
      ).rejects.toThrow(/no longer available/);
      expect(prisma.projectOrder.create).not.toHaveBeenCalled();
      expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    });

    it('400 when stock is tied up by existing reservations', async () => {
      arrangeAccept(confirmedProject(), offerRow());
      // Plenty of physical stock, but all of it is already reserved.
      prisma.supplierListing.findMany.mockImplementation(async (args: any) =>
        (args.where.itemId.in as string[]).map((itemId) => ({
          id: `listing-${itemId}`,
          itemId,
          supplierId: args.where.supplierId,
          status: 'ACTIVE',
          stock: 2,
          reservedStock: 2,
        })),
      );
      await expect(
        service.acceptOffer('proj-1', 'user-1', 'pq-1'),
      ).rejects.toThrow(/no longer available/);
      expect(prisma.projectOrder.create).not.toHaveBeenCalled();
    });

    it('increments reservedStock for every project-order line after award', async () => {
      arrangeAccept(confirmedProject(), offerRow());

      await service.acceptOffer('proj-1', 'user-1', 'pq-1');

      const increments = prisma.supplierListing.updateMany.mock.calls
        .filter((c: any[]) => c[0].data?.reservedStock?.increment)
        .map((c: any[]) => c[0]);
      expect(increments).toHaveLength(2);
      expect(increments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-door' },
            data: { reservedStock: { increment: 2 } },
          }),
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-machine' },
            data: { reservedStock: { increment: 1 } },
          }),
        ]),
      );
    });

    it('writes the awarded alternative back to its BOM line, skipping lines already on it', async () => {
      arrangeAccept(
        confirmedProject({
          bomItems: [
            { id: 'bom-door', itemId: 'item-door' }, // already the awarded item
            { id: 'bom-machine', itemId: 'item-machine-generation-pick' }, // alternative won
          ],
        }),
        offerRow(),
      );

      await service.acceptOffer('proj-1', 'user-1', 'pq-1');

      expect(prisma.billOfMaterialItem.update).toHaveBeenCalledTimes(1);
      expect(prisma.billOfMaterialItem.update).toHaveBeenCalledWith({
        where: { id: 'bom-machine' },
        data: { itemId: 'item-machine' },
      });
    });

    it('composite offer: creates one order per supplier with per-group commissions', async () => {
      const offer = offerRow({
        supplierId: null,
        type: 'COMPOSITE',
        supplierCount: 2,
        items: [
          {
            itemId: 'item-door',
            bomItemId: 'bom-door',
            supplierId: 'trader-1',
            quantity: 2,
            unitPrice: 125,
            totalPrice: 250,
            supplierUnitPrice: 100,
            supplierTotalPrice: 200,
          },
          {
            itemId: 'item-machine',
            bomItemId: 'bom-machine',
            supplierId: 'trader-2',
            quantity: 1,
            unitPrice: 250,
            totalPrice: 250,
            supplierUnitPrice: 200,
            supplierTotalPrice: 200,
          },
        ],
      });
      arrangeAccept(confirmedProject(), offer, 41);

      const result = await service.acceptOffer('proj-1', 'user-1', 'pq-1');

      expect(result.success).toBe(true);
      expect(result.orders).toHaveLength(2);
      expect(prisma.projectOrder.create).toHaveBeenCalledTimes(2);

      const createArgs = prisma.projectOrder.create.mock.calls.map(
        (c: any[]) => c[0].data,
      );
      const order1 = createArgs.find((a: any) => a.traderId === 'trader-1');
      const order2 = createArgs.find((a: any) => a.traderId === 'trader-2');
      expect(order1.total).toBe(250);
      expect(order1.commissionAmount).toBeCloseTo(50, 6); // 250 - 200
      expect(order2.total).toBe(250);
      expect(order2.commissionAmount).toBeCloseTo(50, 6);
      // Timestamp-based order numbers from the same millisecond, distinct and
      // correctly formatted.
      const year = new Date().getFullYear();
      const pattern = new RegExp(`^PRJ-${year}-\\d{13}-\\d{3}-[A-Z0-9]{5}$`);
      const orderNumbers = createArgs.map((a: any) => a.orderNumber);
      expect(orderNumbers.every((n: string) => pattern.test(n))).toBe(true);
      expect(new Set(orderNumbers).size).toBe(2);

      // Composite award: no single assigned trader on the project
      expect(prisma.project.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            assignedTraderId: null,
            status: 'ORDERED',
          }),
        }),
      );
    });

    it('400 when a composite offer line is missing its supplier', async () => {
      const offer = offerRow({
        supplierId: null,
        type: 'COMPOSITE',
        items: [
          {
            itemId: 'item-door',
            bomItemId: 'bom-door',
            supplierId: null,
            quantity: 1,
            unitPrice: 125,
            totalPrice: 125,
            supplierUnitPrice: 100,
            supplierTotalPrice: 100,
          },
        ],
      });
      arrangeAccept(confirmedProject(), offer);
      await expect(
        service.acceptOffer('proj-1', 'user-1', 'pq-1'),
      ).rejects.toThrow(/malformed/);
    });

    it('derives the supplier total from offer items when supplierTotalPrice is null', async () => {
      const offer = offerRow({
        supplierTotalPrice: null,
        items: [
          {
            itemId: 'a',
            bomItemId: 'b1',
            quantity: 1,
            unitPrice: 375,
            totalPrice: 375,
            supplierUnitPrice: 300,
            supplierTotalPrice: 300,
          },
          {
            // legacy row without supplier pricing -> falls back to totalPrice
            itemId: 'b',
            bomItemId: 'b2',
            quantity: 1,
            unitPrice: 125,
            totalPrice: 125,
            supplierUnitPrice: null,
            supplierTotalPrice: null,
          },
        ],
      });
      arrangeAccept(confirmedProject(), offer);

      await service.acceptOffer('proj-1', 'user-1', 'pq-1');

      const createArg = prisma.projectOrder.create.mock.calls[0][0].data;
      // supplierTotal = 300 + 125 (fallback) = 425
      expect(createArg.commissionAmount).toBeCloseTo(75, 6);
      expect(createArg.commissionRate).toBeCloseTo((75 / 425) * 100, 6);
      // legacy item falls back to client unitPrice/totalPrice
      expect(createArg.items.create[1]).toMatchObject({
        unitPrice: 125,
        totalPrice: 125,
      });
    });

    // Controller ruling (fix round 1): the award must bill whatever price
    // admin published, not what the offer itself computed — Montra can
    // quote above or below the offer's own markup (spec Decision 2).
    describe('bills the published quote price', () => {
      it('uses the quote customerPrice for the order total and commission, not the offer total', async () => {
        arrangeAccept(confirmedProject(), offerRow(), 41);
        // Published above the offer's own total (500): admin priced this
        // quote independently.
        prisma.projectQuote.findFirst.mockResolvedValue({
          id: 'pq-1',
          projectId: 'proj-1',
          offerId: 'offer-1',
          customerPrice: 650,
          status: 'PUBLISHED',
        });

        const result = await service.acceptOffer('proj-1', 'user-1', 'pq-1');
        expect(result.success).toBe(true);

        const createArg = prisma.projectOrder.create.mock.calls[0][0].data;
        expect(createArg.total).toBe(650); // published price, not the offer's 500
        expect(createArg.commissionAmount).toBeCloseTo(250, 6); // 650 - 400 supplier cost
        expect(createArg.commissionRate).toBeCloseTo(62.5, 6); // 250 / 400 * 100

        // Supplier dues are untouched by the customer-side re-price: still
        // the offer's own supplier prices, unscaled.
        expect(createArg.items.create).toEqual([
          expect.objectContaining({ itemId: 'item-door', unitPrice: 100, totalPrice: 200 }),
          expect.objectContaining({ itemId: 'item-machine', unitPrice: 200, totalPrice: 200 }),
        ]);

        // The quote is marked ACCEPTED inside the same award transaction.
        expect(prisma.projectQuote.update).toHaveBeenCalledWith({
          where: { id: 'pq-1' },
          data: { status: 'ACCEPTED' },
        });
      });

      it('scales composite lines proportionally, the rounding remainder landing on the last line', async () => {
        // Three single-item suppliers, each offered at 100, so the offer's
        // own total is 300 -- but the quote publishes 100, a ratio of 1/3
        // that cannot divide evenly across three lines at 2dp.
        const offer = offerRow({
          supplierId: null,
          type: 'COMPOSITE',
          totalPrice: 300,
          supplierTotalPrice: 240,
          items: [
            { itemId: 'x1', bomItemId: 'b1', supplierId: 's1', quantity: 1, unitPrice: 100, totalPrice: 100, supplierUnitPrice: 80, supplierTotalPrice: 80 },
            { itemId: 'x2', bomItemId: 'b2', supplierId: 's2', quantity: 1, unitPrice: 100, totalPrice: 100, supplierUnitPrice: 80, supplierTotalPrice: 80 },
            { itemId: 'x3', bomItemId: 'b3', supplierId: 's3', quantity: 1, unitPrice: 100, totalPrice: 100, supplierUnitPrice: 80, supplierTotalPrice: 80 },
          ],
        });
        arrangeAccept(confirmedProject(), offer);
        prisma.projectQuote.findFirst.mockResolvedValue({
          id: 'pq-2',
          projectId: 'proj-1',
          offerId: 'offer-1',
          customerPrice: 100,
          status: 'PUBLISHED',
        });

        await service.acceptOffer('proj-1', 'user-1', 'pq-2');

        expect(prisma.projectOrder.create).toHaveBeenCalledTimes(3);
        const totals = prisma.projectOrder.create.mock.calls.map(
          (c: any[]) => c[0].data.total,
        );
        // 100/3 = 33.333... -> the first two lines round to 33.33 each; the
        // third absorbs the remainder (33.34) so the three sum to exactly
        // the published 100, not 99.99.
        expect(totals).toEqual([33.33, 33.33, 33.34]);
        expect(totals.reduce((a: number, b: number) => a + b, 0)).toBe(100);

        // Every line still pays its supplier the original 80, regardless of
        // where the customer-side rounding remainder landed.
        for (const call of prisma.projectOrder.create.mock.calls) {
          expect(call[0].data.items.create[0]).toMatchObject({
            unitPrice: 80,
            totalPrice: 80,
          });
        }
      });

      it('400s and awards nothing when the quote is no longer PUBLISHED once the lock is held', async () => {
        // Pre-flight (outside the transaction) still sees PUBLISHED; by the
        // time the transaction's re-check runs (after the project-row lock),
        // a concurrent reject/re-publish has moved it off PUBLISHED. This is
        // the same race the dedicated race spec covers for the project-row
        // lock; this covers the quote-status re-check specifically.
        arrangeAccept(confirmedProject(), offerRow());
        prisma.projectQuote.findFirst
          .mockResolvedValueOnce({
            id: 'pq-1',
            projectId: 'proj-1',
            offerId: 'offer-1',
            customerPrice: 500,
            status: 'PUBLISHED',
          })
          .mockResolvedValueOnce(null);

        await expect(
          service.acceptOffer('proj-1', 'user-1', 'pq-1'),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.projectOrder.create).not.toHaveBeenCalled();
        expect(prisma.projectQuote.update).not.toHaveBeenCalled();
      });
    });
  });

  // ---------------- getProjectOrders ----------------

  describe('getProjectOrders', () => {
    it('404 when project not owned', async () => {
      prisma.project.findFirst.mockResolvedValue(null);
      await expect(service.getProjectOrders('proj-1', 'u')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('404 when the project has no orders yet', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        projectOrders: [],
      });
      await expect(service.getProjectOrders('proj-1', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns all project orders (one per supplier), customer-priced', async () => {
      // Stored lines are supplier-priced (100 + 200 = 300) under a marked-up
      // total of 375; the customer sees lines that add up to 375 and no
      // commission fields. See project-privacy.customerProjectOrderView.
      const orders = [
        {
          id: 'po-1',
          orderNumber: 'PRJ-2026-000001',
          total: 375,
          commissionAmount: 75,
          commissionRate: 25,
          items: [
            { id: 'l1', quantity: 1, unitPrice: 100, totalPrice: 100 },
            { id: 'l2', quantity: 2, unitPrice: 100, totalPrice: 200 },
          ],
        },
        { id: 'po-2', orderNumber: 'PRJ-2026-000002', total: 0, items: [] },
      ];
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        projectOrders: orders,
      });

      const result = await service.getProjectOrders('proj-1', 'user-1');
      expect(result.map((o: any) => o.orderNumber)).toEqual([
        'PRJ-2026-000001',
        'PRJ-2026-000002',
      ]);

      const first = result[0] as any;
      expect(first.total).toBe(375);
      expect(
        first.items.reduce((acc: number, l: any) => acc + l.totalPrice, 0),
      ).toBe(375);
      expect(first.items[0]).toMatchObject({ unitPrice: 125, totalPrice: 125 });
      expect(first.items[1]).toMatchObject({ unitPrice: 125, totalPrice: 250 });
      expect(first.commissionAmount).toBeUndefined();
      expect(first.commissionRate).toBeUndefined();
      // The awarded supplier never reaches the customer.
      expect(first.trader).toBeUndefined();
      expect(first.traderId).toBeUndefined();
    });

    it('never reveals the awarded supplier on the returned orders', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        projectOrders: [
          {
            id: 'po-1',
            orderNumber: 'PRJ-2026-000001',
            traderId: 'trader-1',
            trader: { id: 'trader-1', companyName: 'Trader One' },
          },
        ],
      });
      const result = await service.getProjectOrders('proj-1', 'user-1');
      expect(result[0].trader).toBeUndefined();
      expect(result[0].traderId).toBeUndefined();
      expect(result[0].id).toBe('po-1');
    });
  });

  // ---------------- getMatchingItems ----------------

  describe('getMatchingItems', () => {
    it('400 when the BOM is not confirmed', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ bomConfirmedAt: null }),
        bomItems: [{ id: 'bom-1' }],
      });
      await expect(service.getMatchingItems('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('400 when there are no BOM items', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ bomConfirmedAt: new Date() }),
        bomItems: [],
      });
      await expect(service.getMatchingItems('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('dedupes candidates keeping the best score and hides supplier listings', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ bomConfirmedAt: new Date() }),
        bomItems: [
          { id: 'bom-1', category: 'DOOR' },
          { id: 'bom-2', category: 'MACHINE' },
        ],
      });
      const item = {
        id: 'item-1',
        supplierListings: [
          { supplierPrice: 80, stock: 3, leadTimeDays: 2 },
          { supplierPrice: 60, stock: 0, leadTimeDays: 9 },
        ],
      };
      matchingService.matchItemsToBomItem
        .mockResolvedValueOnce([{ item, score: 70 }]) // for bom-1
        .mockResolvedValueOnce([{ item, score: 90 }]); // for bom-2 (better)

      const res = await service.getMatchingItems('proj-1', 'user-1');

      expect(res.totalBomItems).toBe(2);
      expect(res.matchingItems).toHaveLength(1); // deduped
      const m = res.matchingItems[0];
      expect(m.matchScore).toBe(90); // best score wins
      expect(m.matchingBomCategories).toEqual(['DOOR', 'MACHINE']);
      expect(m.supplierListings).toBeUndefined(); // supplier details hidden
      // Min supplier price marked up with the default 3% project commission —
      // raw supplier prices are never shown to the customer.
      expect(m.finalPrice).toBeCloseTo(60 * 1.03, 6);
      // Pre-award the item identity is masked (disintermediation guard).
      expect(m.masked).toBe(false);
      expect(m.stockAvailability).toEqual({
        totalStock: 3,
        lowestLeadTime: 2,
        isAvailable: true,
      });
    });

    it('prices items through the storefront pricing engine when available', async () => {
      const pricingEngine = { getItemPrice: jest.fn().mockResolvedValue({ finalPrice: 71.5 }) };
      const priced = new ProjectsService(
        prisma as any,
        matchingService as any,
        offersService as any,
        undefined,
        pricingEngine as any,
      );
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ bomConfirmedAt: new Date() }),
        bomItems: [{ id: 'bom-1', category: 'DOOR' }],
      });
      const item = {
        id: 'item-1',
        supplierListings: [{ supplierPrice: 60, stock: 3, leadTimeDays: 2 }],
      };
      matchingService.matchItemsToBomItem.mockResolvedValueOnce([{ item, score: 70 }]);

      const res = await priced.getMatchingItems('proj-1', 'user-1');

      expect(pricingEngine.getItemPrice).toHaveBeenCalledWith('item-1', 'user-1');
      expect(res.matchingItems[0].finalPrice).toBe(71.5);
    });

    describe('customer-facing privacy (audit 2026-09-25)', () => {
      const leakyItem = () => ({
        id: 'item-1',
        name: 'Door operator',
        categoryId: 'cat-1',
        category: { id: 'cat-1', name: 'Doors', parent: null },
        // Shape returned by MatchingService: listings include the supplier row.
        supplierListings: [
          {
            id: 'l1',
            supplierId: 'trader-9',
            supplierPrice: 60,
            internalPrice: 55,
            stock: 3,
            leadTimeDays: 2,
            supplier: { id: 'trader-9', companyName: 'Secret Supplier Co' },
          },
        ],
        // Defensive: identity/cost keys must never survive even if a future
        // include puts them on the item itself.
        supplierId: 'trader-9',
        trader: { companyName: 'Secret Supplier Co' },
        commissionRate: 0.03,
      });

      const deepKeys = (v: any, acc = new Set<string>()): Set<string> => {
        if (Array.isArray(v)) v.forEach((x) => deepKeys(x, acc));
        else if (v && typeof v === 'object') {
          for (const [k, x] of Object.entries(v)) {
            acc.add(k);
            deepKeys(x, acc);
          }
        }
        return acc;
      };

      it.each([
        ['pre-award (masked)', { status: 'DRAFT', projectOrders: [] }],
        ['post-award (revealed)', { status: 'ORDERED', projectOrders: [{ id: 'po-1' }] }],
      ])('%s: no supplier price, identity or internal cost reaches the customer', async (_l, over) => {
        const pricingEngine = { getItemPrice: jest.fn().mockResolvedValue({ finalPrice: 71.5 }) };
        const priced = new ProjectsService(prisma as any, matchingService as any, offersService as any, undefined, pricingEngine as any);
        prisma.project.findFirst.mockResolvedValue({
          ...projectRow({ bomConfirmedAt: new Date(), ...over }),
          bomItems: [{ id: 'bom-1', category: 'DOOR' }],
        });
        matchingService.matchItemsToBomItem.mockResolvedValueOnce([{ item: leakyItem(), score: 70 }]);

        const res = await priced.getMatchingItems('proj-1', 'user-1');
        const m: any = res.matchingItems[0];
        const keys = deepKeys(res);
        for (const k of ['supplierListings', 'supplierPrice', 'supplierId', 'supplier', 'trader', 'internalPrice', 'commissionRate']) {
          expect(keys.has(k)).toBe(false);
        }
        expect(JSON.stringify(res)).not.toContain('Secret Supplier Co');
        expect(m.finalPrice).toBe(71.5); // the pricing engine's customer price
        expect(m.stockAvailability).toEqual({ totalStock: 3, lowestLeadTime: 2, isAvailable: true });
      });

      it('never falls back to a supplier-derived price when the engine cannot price an item', async () => {
        const pricingEngine = { getItemPrice: jest.fn().mockRejectedValue(new Error('no listing')) };
        const priced = new ProjectsService(prisma as any, matchingService as any, offersService as any, undefined, pricingEngine as any);
        prisma.project.findFirst.mockResolvedValue({
          ...projectRow({ bomConfirmedAt: new Date() }),
          bomItems: [{ id: 'bom-1', category: 'DOOR' }],
        });
        matchingService.matchItemsToBomItem.mockResolvedValueOnce([{ item: leakyItem(), score: 70 }]);
        const res = await priced.getMatchingItems('proj-1', 'user-1');
        expect(res.matchingItems[0].finalPrice).toBe(0);
      });
    });
  });
  // ---------------- updateBomItem pinning ----------------

  describe('updateBomItem customerPinned', () => {
    beforeEach(() => {
      prisma.project.findFirst.mockResolvedValue({ ...projectRow(), _count: { projectOrders: 0 } });
      prisma.billOfMaterialItem.findFirst.mockResolvedValue({
        id: 'bom-1', projectId: 'proj-1', itemId: 'item-A', customerPinned: false,
      });
      prisma.item.findUnique.mockResolvedValue({ id: 'item-B', category: { name: 'MACHINE' } });
      prisma.projectOrder.count.mockResolvedValue(0);
      prisma.projectQuote.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.update.mockResolvedValue(projectRow());
      prisma.billOfMaterialItem.update.mockResolvedValue({ id: 'bom-1', projectId: 'proj-1', itemId: 'item-A' });
    });

    const updateData = () => prisma.billOfMaterialItem.update.mock.calls[0][0].data;

    it('does not pin when the itemId echoes the current item (quantity-only edit)', async () => {
      await service.updateBomItem('proj-1', 'user-1', 'bom-1', { itemId: 'item-A', quantity: 3 } as any);
      expect(updateData()).toEqual({ quantity: 3 });
      expect(updateData()).not.toHaveProperty('customerPinned');
      expect(prisma.item.findUnique).not.toHaveBeenCalled();
    });

    it('pins when the customer swaps to a different item', async () => {
      await service.updateBomItem('proj-1', 'user-1', 'bom-1', { itemId: 'item-B' } as any);
      expect(updateData()).toEqual({ itemId: 'item-B', customerPinned: true });
    });
  });
});
