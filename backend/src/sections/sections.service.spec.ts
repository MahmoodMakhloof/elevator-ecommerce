import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SectionsService } from './sections.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const CAIRO = { id: 's1', latitude: 30.0444, longitude: 31.2357 };
const ALEX = { id: 's2', latitude: 31.2001, longitude: 29.9187 };

describe('SectionsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: SectionsService;

  beforeEach(() => {
    prisma = createMockPrisma(['sectionCountry', 'section', 'sectionDistance', 'traderSection']);
    service = new SectionsService(prisma as any);
  });

  describe('createCountry', () => {
    it('rejects a duplicate country code', async () => {
      prisma.sectionCountry.findUnique.mockResolvedValue({ id: 'c1', code: 'EG' });
      await expect(
        service.createCountry({ name: 'Egypt', code: 'EG' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.sectionCountry.create).not.toHaveBeenCalled();
    });
  });

  describe('calculateDistance', () => {
    it('computes the haversine distance (Cairo->Alexandria ~181 km) and caches it', async () => {
      prisma.section.findUnique
        .mockResolvedValueOnce(CAIRO)
        .mockResolvedValueOnce(ALEX);
      prisma.sectionDistance.upsert.mockResolvedValue({});

      const res = await service.calculateDistance({
        sourceSectionId: 's1',
        destinationSectionId: 's2',
      });

      expect(res.distanceKm).toBeGreaterThan(170);
      expect(res.distanceKm).toBeLessThan(190);
      // Rounded to 2 decimal places.
      expect(res.distanceKm).toBe(Math.round(res.distanceKm * 100) / 100);
      expect(prisma.sectionDistance.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: { sourceSectionId: 's1', destinationSectionId: 's2', distanceKm: res.distanceKm },
        }),
      );
    });

    it('404s when the source section is missing', async () => {
      prisma.section.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.calculateDistance({ sourceSectionId: 'x', destinationSectionId: 's2' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getDistance', () => {
    it('returns 0 for identical sections without touching the DB', async () => {
      await expect(service.getDistance('same', 'same')).resolves.toBe(0);
      expect(prisma.sectionDistance.findUnique).not.toHaveBeenCalled();
    });

    it('returns the cached distance without recomputing', async () => {
      prisma.sectionDistance.findUnique.mockResolvedValue({ distanceKm: 42.5 });
      await expect(service.getDistance('s1', 's2')).resolves.toBe(42.5);
      expect(prisma.section.findMany).not.toHaveBeenCalled();
      expect(prisma.sectionDistance.upsert).not.toHaveBeenCalled();
    });

    it('computes, caches and returns when no cached row exists', async () => {
      prisma.sectionDistance.findUnique.mockResolvedValue(null);
      prisma.section.findMany.mockResolvedValue([CAIRO, ALEX]);
      prisma.sectionDistance.upsert.mockResolvedValue({});

      const km = await service.getDistance('s1', 's2');
      expect(km).toBeGreaterThan(170);
      expect(km).toBeLessThan(190);
      expect(prisma.sectionDistance.upsert).toHaveBeenCalledTimes(1);
    });

    it('404s when one of the two sections is missing', async () => {
      prisma.sectionDistance.findUnique.mockResolvedValue(null);
      prisma.section.findMany.mockResolvedValue([CAIRO]);
      await expect(service.getDistance('s1', 'missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('updateTraderSections', () => {
    it('rejects when any provided section id is unknown', async () => {
      prisma.section.findMany.mockResolvedValue([{ id: 'a' }]); // asked for 2, found 1
      await expect(
        service.updateTraderSections('t1', ['a', 'b']),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.traderSection.deleteMany).not.toHaveBeenCalled();
    });

    it('replaces existing assignments with the new active set', async () => {
      prisma.section.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
      prisma.traderSection.deleteMany.mockResolvedValue({ count: 1 });
      prisma.traderSection.createMany.mockResolvedValue({ count: 2 });
      prisma.traderSection.findMany.mockResolvedValue([]);

      await service.updateTraderSections('t1', ['a', 'b']);

      expect(prisma.traderSection.deleteMany).toHaveBeenCalledWith({ where: { traderId: 't1' } });
      expect(prisma.traderSection.createMany).toHaveBeenCalledWith({
        data: [
          { traderId: 't1', sectionId: 'a', isActive: true },
          { traderId: 't1', sectionId: 'b', isActive: true },
        ],
      });
    });

    it('empty array clears assignments (deliver-everywhere fallback)', async () => {
      prisma.traderSection.deleteMany.mockResolvedValue({ count: 2 });
      prisma.traderSection.findMany.mockResolvedValue([]);

      await service.updateTraderSections('t1', []);
      expect(prisma.traderSection.deleteMany).toHaveBeenCalledWith({ where: { traderId: 't1' } });
      expect(prisma.traderSection.createMany).not.toHaveBeenCalled();
    });
  });

  describe('toggleTraderSection', () => {
    it('creates an active assignment when none exists', async () => {
      prisma.section.findUnique.mockResolvedValue({ id: 's1' });
      prisma.traderSection.findUnique.mockResolvedValue(null);
      prisma.traderSection.create.mockResolvedValue({ isActive: true });

      const res = await service.toggleTraderSection('t1', 's1');
      expect(res.isActive).toBe(true);
      expect(prisma.traderSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { traderId: 't1', sectionId: 's1', isActive: true },
        }),
      );
    });

    it('flips isActive when an assignment exists', async () => {
      prisma.section.findUnique.mockResolvedValue({ id: 's1' });
      prisma.traderSection.findUnique.mockResolvedValue({ isActive: true });
      prisma.traderSection.update.mockResolvedValue({ isActive: false });

      const res = await service.toggleTraderSection('t1', 's1');
      expect(res.isActive).toBe(false);
      expect(prisma.traderSection.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { isActive: false } }),
      );
    });

    it('rejects an unknown section', async () => {
      prisma.section.findUnique.mockResolvedValue(null);
      await expect(service.toggleTraderSection('t1', 'nope')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });
});
