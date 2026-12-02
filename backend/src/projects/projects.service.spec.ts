import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for ProjectsService branches that are hard or impossible to
 * reach over HTTP (inactive-user guard short-circuits at the JWT strategy,
 * formula-evaluator edge cases, BOM edit / confirm guards).
 */
describe('ProjectsService', () => {
  let service: ProjectsService;
  let prisma: MockPrisma;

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
      'supplierListing',
      'systemSetting',
    ]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: PrismaService, useValue: prisma },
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

    it('a spec change reverts to DRAFT under the project lock', async () => {
      const project = projectRow({ bomConfirmedAt: new Date() });
      prisma.project.findFirst.mockResolvedValue(project);
      prisma.project.update.mockResolvedValue(project);
      prisma.projectSpecification.findFirst.mockResolvedValue(specRow());
      prisma.projectSpecification.update.mockResolvedValue(specRow({ stops: 8 }));
      prisma.billOfMaterialItem.deleteMany.mockResolvedValue({ count: 2 });
      prisma.bomPattern.findFirst.mockResolvedValue(null);

      await service.update('proj-1', 'user-1', { spec: baseSpecDto } as any);

      expect(prisma.$queryRaw).toHaveBeenCalled();
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: null, status: 'DRAFT' },
      });
    });

    it('refuses to edit a legacy awarded (ORDERED) project', async () => {
      prisma.project.findFirst.mockResolvedValue(projectRow({ status: 'ORDERED' }));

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

    it('never creates the BOM item when the project is ORDERED by the time the lock is held', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        specifications: [specRow()],
      });
      prisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        name: 'Some Item',
        category: { name: 'Premium Doors' },
      });
      prisma.project.findUnique.mockResolvedValue({ id: 'proj-1', status: 'ORDERED' });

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

    it('only stamps bomConfirmedAt — the project stays DRAFT (free BOM tool)', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow(),
        bomItems: [{ id: 'bom-1' }],
      });
      prisma.project.update.mockResolvedValue(projectRow({ bomConfirmedAt: new Date() }));

      await service.confirmBom('proj-1', 'user-1');

      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: expect.any(Date) },
      });
    });

    it('rejects re-confirming an ORDERED project and never touches it', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...projectRow({ status: 'ORDERED', bomConfirmedAt: new Date() }),
        bomItems: [{ id: 'bom-1' }],
      });

      await expect(service.confirmBom('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('is idempotent: an already-confirmed BOM returns the bare project without writing', async () => {
      const confirmed = {
        ...projectRow({ bomConfirmedAt: new Date() }),
        bomItems: [{ id: 'bom-1' }],
      };
      prisma.project.findFirst.mockResolvedValue(confirmed);

      const result = await service.confirmBom('proj-1', 'user-1');

      const { bomItems: _b, ...bare } = confirmed;
      expect(result).toEqual(bare);
      expect(result).not.toHaveProperty('bomItems');
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ---------------- unconfirmBom ----------------

  describe('unconfirmBom', () => {
    it('clears bomConfirmedAt under the project lock', async () => {
      prisma.project.findFirst.mockResolvedValue(projectRow({ bomConfirmedAt: new Date() }));
      const order: string[] = [];
      prisma.$queryRaw.mockImplementation(async () => {
        order.push('lock');
        return undefined;
      });
      prisma.project.update.mockImplementation(async () => {
        order.push('revert');
        return projectRow();
      });

      await service.unconfirmBom('proj-1', 'user-1');

      expect(order).toEqual(['lock', 'revert']);
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'proj-1' },
        data: { bomConfirmedAt: null, status: 'DRAFT' },
      });
    });

    it('rejects unconfirming an ORDERED project', async () => {
      prisma.project.findFirst.mockResolvedValue(
        projectRow({ status: 'ORDERED', bomConfirmedAt: new Date() }),
      );

      await expect(service.unconfirmBom('proj-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ---------------- updateBomItem pinning ----------------

  describe('updateBomItem customerPinned', () => {
    beforeEach(() => {
      prisma.project.findFirst.mockResolvedValue(projectRow());
      prisma.billOfMaterialItem.findFirst.mockResolvedValue({
        id: 'bom-1', projectId: 'proj-1', itemId: 'item-A', customerPinned: false,
      });
      prisma.item.findUnique.mockResolvedValue({ id: 'item-B', category: { name: 'MACHINE' } });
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
