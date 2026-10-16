import { NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { ShowcaseClientsService, toPublicClient } from './showcase-clients.service';

describe('ShowcaseClientsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: ShowcaseClientsService;
  const row = {
    id: 'c1',
    name: 'Emperor Developments',
    nameAr: 'إمبرور',
    logo: 'https://x/emperor.png',
    website: null,
    isPublished: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = createMockPrisma(['showcaseClient']);
    service = new ShowcaseClientsService(prisma as any);
  });

  it('public shape is whitelisted (no publish flag, sort or timestamps)', () => {
    expect(Object.keys(toPublicClient(row as any)).sort()).toEqual(['id', 'logo', 'name', 'nameAr', 'website']);
  });

  it('lists only published clients that have a logo', async () => {
    prisma.showcaseClient.findMany.mockResolvedValue([row, { ...row, id: 'c2', logo: '  ' }]);
    const res = await service.listPublished();
    expect(prisma.showcaseClient.findMany.mock.calls[0][0].where).toEqual({ isPublished: true });
    expect(res.items.map((c) => c.id)).toEqual(['c1']);
    expect(res.total).toBe(1);
  });

  it('blank optional fields are stored as null', async () => {
    prisma.showcaseClient.create.mockResolvedValue(row);
    await service.create({ name: ' Emperor ', nameAr: '  ', logo: 'https://x/l.png', website: '' });
    expect(prisma.showcaseClient.create.mock.calls[0][0].data).toMatchObject({
      name: 'Emperor',
      nameAr: null,
      website: null,
      isPublished: true,
      sortOrder: 0,
    });
  });

  it('updating or deleting a missing client is a 404', async () => {
    prisma.showcaseClient.findUnique.mockResolvedValue(null);
    await expect(service.update('nope', { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    prisma.showcaseClient.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.remove('nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});
