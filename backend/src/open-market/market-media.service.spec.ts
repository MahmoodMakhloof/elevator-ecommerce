import { BadRequestException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { MarketFilesService } from './market-files.service';

/** Security audit 2026-12-07: part-request photos / voice notes go to private storage. */
describe('MarketFilesService — private request media', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let storage: { put: jest.Mock; delete: jest.Mock };
  let service: MarketFilesService;
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
  const m4a = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(32)]);

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-config-0123456789';
    prisma = createMockPrisma(['user', 'marketFile']);
    prisma.user.findUnique.mockResolvedValue({ locale: 'en' });
    prisma.marketFile.aggregate.mockResolvedValue({ _count: { _all: 0 }, _sum: { sizeBytes: 0 } });
    prisma.marketFile.create.mockResolvedValue({});
    storage = { put: jest.fn(async () => undefined), delete: jest.fn(async () => undefined) };
    service = new MarketFilesService(prisma as any, storage as any);
  });

  it('a photo is stored PRIVATELY and comes back with a stable url and a signed link', async () => {
    const res = await service.uploadMedia({ id: 'u1' }, { buffer: jpg, originalname: 'IMG_1.HEIC' } as any, 'photo');
    expect(storage.put.mock.calls[0][0]).toMatch(/^market-files\/\d+-[a-f0-9]{12}\.jpg$/);
    expect(storage.put.mock.calls[0][3]).toBe('private');
    expect(res.url).toMatch(/\/market\/files\/\d+-[a-f0-9]{12}\.jpg$/);
    expect(res.signedUrl).toMatch(/\/market\/files\/dl\/\d+\/[A-Za-z0-9_-]{43}\/\d+-[a-f0-9]{12}\.jpg$/);
  });

  it('a voice note is read from its bytes and stored privately', async () => {
    const res = await service.uploadMedia({ id: 'u1' }, { buffer: m4a, originalname: 'voice.m4a' } as any, 'voice');
    expect(res.mime).toBe('audio/mp4');
    expect(storage.put.mock.calls[0][3]).toBe('private');
  });

  it('refuses a file that is not what it claims', async () => {
    await expect(service.uploadMedia({ id: 'u1' }, { buffer: Buffer.from('<html>hello world</html>'), originalname: 'a.jpg' } as any, 'photo')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.uploadMedia({ id: 'u1' }, { buffer: jpg, originalname: 'a.m4a' } as any, 'voice')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('private request media must be the poster’s own files of the right kind', async () => {
    const mine = '/api/v1/market/files/1764590000000-0123456789ab.jpg';
    const theirs = '/api/v1/market/files/1764590000000-0123456789cd.jpg';
    const audioAsPhoto = '/api/v1/market/files/1764590000000-0123456789ef.m4a';
    prisma.marketFile.findMany.mockResolvedValue([
      { filename: '1764590000000-0123456789ab.jpg', mimeType: 'image/jpeg' },
      { filename: '1764590000000-0123456789ef.m4a', mimeType: 'audio/mp4' },
    ]);
    const bad = await service.foreignPrivateMedia('u1', [mine, theirs, audioAsPhoto], null);
    expect(bad).toEqual([theirs, audioAsPhoto]);
    expect(prisma.marketFile.findMany.mock.calls[0][0].where.uploaderId).toBe('u1');
  });
});
