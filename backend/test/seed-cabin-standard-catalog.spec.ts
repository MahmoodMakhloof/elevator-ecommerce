import {
  foldName,
  optionCode,
  seedStandardCabinCatalog,
  STANDARD_GROUPS,
} from '../prisma/seed-cabin-standard-catalog';

describe('cabin standard catalog promotion', () => {
  describe('foldName', () => {
    it('treats case differences as the same material', () => {
      expect(foldName('Stainless 304')).toBe(foldName('stainless 304'));
    });

    it('treats collapsed whitespace as the same material', () => {
      expect(foldName('Stainless  304')).toBe(foldName('Stainless 304'));
    });

    it('keeps genuinely different materials apart', () => {
      expect(foldName('Stainless 304')).not.toBe(foldName('Stainless 316'));
    });
  });

  describe('optionCode', () => {
    it('produces a stable slug', () => {
      expect(optionCode('Brushed Stainless 304')).toBe('brushed_stainless_304');
    });

    it('keeps Arabic names intact rather than romanising them', () => {
      expect(optionCode('استانلس مطفي')).toBe('استانلس_مطفي');
    });

    it('never produces an empty code', () => {
      expect(optionCode('///')).toBe('option');
    });
  });

  describe('promotion', () => {
    const makePrisma = (over: Partial<any> = {}) => {
      const upsertedOptions: any[] = [];
      const upsertedPrices: any[] = [];
      return {
        mock: { upsertedOptions, upsertedPrices },
        prisma: {
          cabinOptionGroup: {
            upsert: jest.fn(({ where }: any) => ({ id: `group-${where.code}` })),
          },
          cabinOption: {
            upsert: jest.fn(({ where, create }: any) => {
              const id = `opt-${where.groupId_code.groupId}-${where.groupId_code.code}`;
              upsertedOptions.push({ id, ...create });
              return { id };
            }),
          },
          cabinManufacturerOptionPrice: {
            upsert: jest.fn(({ where, create }: any) => {
              upsertedPrices.push({ ...where.manufacturerId_optionId, ...create });
              return {};
            }),
          },
          cabinMaterial: { findMany: jest.fn().mockResolvedValue([]) },
          cabinFloorOption: { findMany: jest.fn().mockResolvedValue([]) },
          cabinDoorStyle: { findMany: jest.fn().mockResolvedValue([]) },
          $disconnect: jest.fn(),
          ...over,
        } as any,
      };
    };

    const material = (over: Partial<any> = {}) => ({
      manufacturerId: 'mfg-1',
      kind: 'WALL',
      name: 'Stainless 304',
      nameAr: null,
      swatchImage: null,
      priceModifier: 0,
      pricePerSqM: 1850,
      isActive: true,
      ...over,
    });

    it('seeds every canonical group', async () => {
      const { prisma } = makePrisma();
      const summary = await seedStandardCabinCatalog(prisma, { disconnect: false });
      expect(summary.groups).toBe(STANDARD_GROUPS.length);
    });

    it('collapses the same material from two manufacturers onto one shared option', async () => {
      const { prisma, mock } = makePrisma({
        cabinMaterial: {
          findMany: jest.fn().mockResolvedValue([
            material({ manufacturerId: 'mfg-1', name: 'Stainless 304' }),
            material({ manufacturerId: 'mfg-2', name: 'stainless  304' }),
          ]),
        },
      });

      await seedStandardCabinCatalog(prisma, { disconnect: false });

      const optionIds = new Set(mock.upsertedPrices.map((p) => p.optionId));
      expect(optionIds.size).toBe(1);
      expect(mock.upsertedPrices).toHaveLength(2);
    });

    it('keeps each manufacturer own rate on the shared option', async () => {
      const { prisma, mock } = makePrisma({
        cabinMaterial: {
          findMany: jest.fn().mockResolvedValue([
            material({ manufacturerId: 'mfg-1', pricePerSqM: 1850 }),
            material({ manufacturerId: 'mfg-2', pricePerSqM: 2100 }),
          ]),
        },
      });

      await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(mock.upsertedPrices).toEqual([
        expect.objectContaining({ manufacturerId: 'mfg-1', price: 1850 }),
        expect.objectContaining({ manufacturerId: 'mfg-2', price: 2100 }),
      ]);
    });

    it('routes a ceiling material to the ceiling group, not the wall group', async () => {
      const { prisma, mock } = makePrisma({
        cabinMaterial: {
          findMany: jest.fn().mockResolvedValue([material({ kind: 'CEILING', name: 'LED Panel' })]),
        },
      });

      await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(mock.upsertedOptions[0].groupId).toBe('group-CEILING_DESIGN');
    });

    it('converts a door style flat price straight across, since doors are priced per door', async () => {
      const { prisma, mock } = makePrisma({
        cabinDoorStyle: {
          findMany: jest.fn().mockResolvedValue([
            {
              manufacturerId: 'mfg-1',
              name: 'Centre Opening',
              nameAr: null,
              swatchImage: null,
              priceModifier: 4000,
              isActive: true,
            },
          ]),
        },
      });

      await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(mock.upsertedPrices[0]).toMatchObject({ price: 4000 });
    });

    it('reports a flat-only wall price rather than silently reinterpreting it as a rate', async () => {
      const { prisma, mock } = makePrisma({
        cabinMaterial: {
          findMany: jest
            .fn()
            .mockResolvedValue([material({ pricePerSqM: 0, priceModifier: 5000 })]),
        },
      });

      const summary = await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(summary.skipped).toHaveLength(1);
      expect(summary.skipped[0]).toMatch(/Stainless 304/);
      expect(mock.upsertedPrices).toHaveLength(0);
    });

    it('never seeds an offered option at price 0 — saveMyPrices would refuse it', async () => {
      const { prisma, mock } = makePrisma({
        cabinMaterial: {
          findMany: jest
            .fn()
            .mockResolvedValue([material({ pricePerSqM: 0, priceModifier: 0, isActive: true })]),
        },
      });

      const summary = await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(mock.upsertedPrices[0]).toMatchObject({ price: 0, isOffered: false });
      expect(summary.pricesCreated).toBe(0);
      expect(summary.skipped).toHaveLength(1);
      expect(summary.skipped[0]).toMatch(/Stainless 304/);
    });

    it('never seeds an offered door style at price 0', async () => {
      const { prisma, mock } = makePrisma({
        cabinDoorStyle: {
          findMany: jest.fn().mockResolvedValue([
            {
              manufacturerId: 'mfg-1',
              name: 'Standard door',
              nameAr: null,
              swatchImage: null,
              priceModifier: 0,
              isActive: true,
            },
          ]),
        },
      });

      await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(mock.upsertedPrices[0]).toMatchObject({ price: 0, isOffered: false });
    });

    it('carries a deactivated legacy option across as not offered', async () => {
      const { prisma, mock } = makePrisma({
        cabinMaterial: {
          findMany: jest.fn().mockResolvedValue([material({ isActive: false })]),
        },
      });

      await seedStandardCabinCatalog(prisma, { disconnect: false });

      expect(mock.upsertedPrices[0]).toMatchObject({ isOffered: false });
    });
  });
});
