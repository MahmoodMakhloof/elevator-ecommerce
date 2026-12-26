import { NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('CategoriesService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let activityLogs: {
    logCategoryCreated: jest.Mock;
    logCategoryUpdated: jest.Mock;
    logCategoryDeleted: jest.Mock;
  };
  let service: CategoriesService;

  beforeEach(() => {
    prisma = createMockPrisma(['category']);
    activityLogs = {
      logCategoryCreated: jest.fn().mockResolvedValue(undefined),
      logCategoryUpdated: jest.fn().mockResolvedValue(undefined),
      logCategoryDeleted: jest.fn().mockResolvedValue(undefined),
    };
    service = new CategoriesService(prisma as any, activityLogs as any);
  });

  describe('create', () => {
    it('generates a slug from the name and lowercases/hyphenates it', async () => {
      prisma.category.findUnique.mockResolvedValue(null); // slug free
      prisma.category.create.mockImplementation(async ({ data }: any) => ({ id: 'c1', ...data }));

      const res = await service.create({ name: 'Door  Motors & Parts' } as any, 'admin-1');

      expect(prisma.category.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ slug: 'door-motors-parts' }),
      });
      expect(res.slug).toBe('door-motors-parts');
      expect(activityLogs.logCategoryCreated).toHaveBeenCalledWith('c1', 'admin-1', res.name);
    });

    it('suffixes the slug until unique when the base slug is taken', async () => {
      prisma.category.findUnique
        .mockResolvedValueOnce({ id: 'other', slug: 'motors' }) // 'motors' taken
        .mockResolvedValueOnce({ id: 'other2', slug: 'motors-1' }) // 'motors-1' taken
        .mockResolvedValueOnce(null); // 'motors-2' free
      prisma.category.create.mockImplementation(async ({ data }: any) => ({ id: 'c2', ...data }));

      const res = await service.create({ name: 'Motors' } as any);
      expect(res.slug).toBe('motors-2');
    });

    it('uses a generated unique slug for Arabic names', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      prisma.category.create.mockImplementation(async ({ data }: any) => ({ id: 'c3', ...data }));

      const res = await service.create({ name: 'محركات' } as any);
      expect(res.slug).toMatch(/^category-\d+-/);
    });

    it('still creates the category when activity logging fails', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue({ id: 'c4', name: 'X', slug: 'x' });
      activityLogs.logCategoryCreated.mockRejectedValue(new Error('log down'));
      const errSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

      await expect(service.create({ name: 'X' } as any, 'admin-1')).resolves.toEqual(
        expect.objectContaining({ id: 'c4' }),
      );
      errSpy.mockRestore();
    });
  });

  describe('findAll', () => {
    it('rolls child item counts up into the parent total when including children', async () => {
      prisma.category.findMany.mockResolvedValue([
        {
          id: 'root',
          parentId: null,
          _count: { items: 2 }, // 2 items directly on the parent
          children: [
            { id: 'a', parentId: 'root', _count: { items: 10 } },
            { id: 'b', parentId: 'root', _count: { items: 5 } },
          ],
        },
      ]);

      const res = (await service.findAll()) as any[];

      expect(res).toHaveLength(1);
      expect(res[0]._count.items).toBe(17); // 2 + 10 + 5 across the subtree
      // children keep their own direct counts untouched
      expect(res[0].children[0]._count.items).toBe(10);
      expect(res[0].children[1]._count.items).toBe(5);
    });

    it('treats a missing child count as zero', async () => {
      prisma.category.findMany.mockResolvedValue([
        {
          id: 'root',
          parentId: null,
          _count: { items: 0 },
          children: [{ id: 'a', parentId: 'root' }], // no _count
        },
      ]);

      const res = (await service.findAll()) as any[];
      expect(res[0]._count.items).toBe(0);
    });

    it('leaves counts untouched when children are not included', async () => {
      prisma.category.findMany.mockResolvedValue([
        { id: 'x', parentId: null, _count: { items: 3 } },
      ]);

      const res = (await service.findAll(false)) as any[];
      expect(res[0]._count.items).toBe(3);
    });
  });

  describe('findParents', () => {
    it('returns each parent with the whole subtree item total', async () => {
      prisma.category.findMany.mockResolvedValue([
        {
          id: 'p',
          parentId: null,
          _count: { items: 0 },
          children: [
            { id: 'c1', _count: { items: 4 } },
            { id: 'c2', _count: { items: 6 } },
          ],
        },
      ]);

      const res = (await service.findParents()) as any[];
      expect(res[0]._count.items).toBe(10);
    });
  });

  describe('findOne', () => {
    it('404s when the category does not exist', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('answers by id, and by slug when no id matches', async () => {
      prisma.category.findUnique.mockImplementation(async ({ where }: any) => (where.id === 'c1' || where.slug === 'door-cams' ? { id: 'c1' } : null));
      await expect(service.findOne('c1')).resolves.toEqual({ id: 'c1' });
      await expect(service.findOne('door-cams')).resolves.toEqual({ id: 'c1' });
    });
  });

  describe('update', () => {
    it('404s when the category does not exist and never updates', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.update('missing', { name: 'X' } as any)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.category.update).not.toHaveBeenCalled();
    });

    it('regenerates the slug when the name changes and no slug is provided', async () => {
      prisma.category.findUnique
        .mockResolvedValueOnce({ id: 'c1', name: 'Old', slug: 'old' }) // load current
        .mockResolvedValueOnce(null); // generated slug free
      prisma.category.update.mockImplementation(async ({ data }: any) => ({ id: 'c1', ...data }));

      await service.update('c1', { name: 'New Name' } as any, 'admin-1');

      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: expect.objectContaining({ slug: 'new-name' }),
      });
      expect(activityLogs.logCategoryUpdated).toHaveBeenCalledWith(
        'c1',
        'admin-1',
        'New Name',
        { changes: ['name'] },
      );
    });

    it('suffixes an explicitly provided slug that collides with another category', async () => {
      prisma.category.findUnique
        .mockResolvedValueOnce({ id: 'c1', name: 'Cat', slug: 'cat' }) // load current
        .mockResolvedValueOnce({ id: 'other', slug: 'taken' }) // 'taken' belongs to other
        .mockResolvedValueOnce(null); // 'taken-1' free
      prisma.category.update.mockImplementation(async ({ data }: any) => ({ id: 'c1', ...data }));

      await service.update('c1', { slug: 'taken' } as any);

      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: expect.objectContaining({ slug: 'taken-1' }),
      });
    });

    it('keeps the provided slug when the only match is the category itself', async () => {
      prisma.category.findUnique
        .mockResolvedValueOnce({ id: 'c1', name: 'Cat', slug: 'old-slug' })
        .mockResolvedValueOnce({ id: 'c1', slug: 'mine' }); // matches self -> ok
      prisma.category.update.mockImplementation(async ({ data }: any) => ({ id: 'c1', ...data }));

      await service.update('c1', { slug: 'mine' } as any);

      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: expect.objectContaining({ slug: 'mine' }),
      });
    });
  });

  describe('remove', () => {
    it('404s when the category does not exist and never deletes', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.remove('missing')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.category.delete).not.toHaveBeenCalled();
    });

    it('deletes the category by id and logs the deletion', async () => {
      prisma.category.findUnique.mockResolvedValue({ id: 'c1', name: 'Cat' });
      prisma.category.delete.mockResolvedValue({ id: 'c1' });

      const res = await service.remove('c1', 'admin-1');

      expect(prisma.category.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
      expect(activityLogs.logCategoryDeleted).toHaveBeenCalledWith('c1', 'admin-1', 'Cat');
      expect(res.message).toMatch(/deleted/i);
    });
  });
});
