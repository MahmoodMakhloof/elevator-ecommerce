import { BadRequestException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { CompletedProjectsService, imagesOf, toPublicProject } from './completed-projects.service';

describe('CompletedProjectsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: CompletedProjectsService;
  const row = {
    id: 'p1',
    title: 'Tower',
    titleAr: 'برج',
    governorate: 'القاهرة',
    buildingType: 'سكني',
    floors: 10,
    elevatorsCount: 2,
    description: 'وصف المشروع',
    images: ['https://x/1.jpg', 5, ''],
    completedAt: null,
    isPublished: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = createMockPrisma(['completedProject']);
    service = new CompletedProjectsService(prisma as any);
  });

  it('imagesOf keeps only non-empty strings', () => {
    expect(imagesOf(['a', 1, '', null, 'b'])).toEqual(['a', 'b']);
    expect(imagesOf(null)).toEqual([]);
  });

  it('public shape is whitelisted (no publish flag, sort or timestamps)', () => {
    const p = toPublicProject(row as any);
    expect(Object.keys(p).sort()).toEqual(
      ['buildingType', 'completedAt', 'description', 'elevatorsCount', 'floors', 'governorate', 'id', 'images', 'title', 'titleAr'].sort(),
    );
    expect(p.images).toEqual(['https://x/1.jpg']);
  });

  it('lists only published projects publicly', async () => {
    prisma.completedProject.findMany.mockResolvedValue([row]);
    const res = await service.listPublished();
    expect(prisma.completedProject.findMany.mock.calls[0][0].where).toEqual({ isPublished: true });
    expect(res.total).toBe(1);
  });

  it('a draft is a 404 publicly', async () => {
    prisma.completedProject.findFirst.mockResolvedValue(null);
    await expect(service.getPublished('p1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses to publish a project without images', async () => {
    await expect(
      service.create({ ...row, images: [], isPublished: true, completedAt: undefined } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.completedProject.findUnique.mockResolvedValue({ ...row, images: [], isPublished: false });
    await expect(service.update('p1', { isPublished: true })).rejects.toBeInstanceOf(BadRequestException);
  });
});
