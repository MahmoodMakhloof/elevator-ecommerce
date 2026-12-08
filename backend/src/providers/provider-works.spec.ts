import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import {
  MAX_WORK_PHOTOS,
  ProviderWorksService,
  canKeepWorks,
  cleanWorkCaption,
  cleanWorkPhotos,
  diffWorkPhotos,
  publicWorkGroups,
  type WorkRow,
} from './provider-works';

const BASE = 'https://api.montralift.com';
const IMG = (n: number) => `${BASE}/uploads/work-${n}.jpg`;
const CAT = (id: string) => ({ id, slug: id, nameAr: id, nameEn: id, icon: null, group: 'ELEVATOR' });
const row = (categoryId: string, photos: Array<{ id: string; hidden?: boolean; sortOrder?: number }>, caption: string | null = null): WorkRow => ({
  id: `w-${categoryId}`,
  categoryId,
  caption,
  updatedAt: new Date('2026-12-08T00:00:00Z'),
  category: CAT(categoryId),
  photos: photos.map((p, i) => ({ id: p.id, url: IMG(i), sortOrder: p.sortOrder ?? i, hiddenAt: p.hidden ? new Date() : null, hiddenReason: p.hidden ? 'x' : null })),
});

describe('provider works (pure)', () => {
  it('cleans the photo list: trims, drops duplicates and blanks, keeps the order', () => {
    expect(cleanWorkPhotos([` ${IMG(1)} `, IMG(2), IMG(1), '', 3])).toEqual([IMG(1), IMG(2)]);
    expect(cleanWorkPhotos(undefined)).toEqual([]);
  });

  it(`refuses more than ${MAX_WORK_PHOTOS} photos per service`, () => {
    const many = Array.from({ length: MAX_WORK_PHOTOS + 1 }, (_, i) => IMG(i));
    expect(() => cleanWorkPhotos(many)).toThrow('At most');
    expect(cleanWorkPhotos(many.slice(0, MAX_WORK_PHOTOS))).toHaveLength(MAX_WORK_PHOTOS);
  });

  it('caption: single-spaced, capped at 300, empty → null', () => {
    expect(cleanWorkCaption('  تركيب   مصعد  ')).toBe('تركيب مصعد');
    expect(cleanWorkCaption('   ')).toBeNull();
    expect(cleanWorkCaption(null)).toBeNull();
    expect(cleanWorkCaption('a'.repeat(400))).toHaveLength(300);
  });

  it('who may keep works: verified pros, applicants and declared technicians/companies; never a plain owner', () => {
    expect(canKeepWorks({ proType: 'TECHNICIAN', declaredRole: 'OWNER', hasApplication: false })).toBe(true);
    expect(canKeepWorks({ proType: null, declaredRole: null, hasApplication: true })).toBe(true);
    expect(canKeepWorks({ proType: null, declaredRole: 'COMPANY', hasApplication: false })).toBe(true);
    expect(canKeepWorks({ proType: null, declaredRole: 'OWNER', hasApplication: false })).toBe(false);
    expect(canKeepWorks({ proType: null, declaredRole: null, hasApplication: false })).toBe(false);
    expect(canKeepWorks(null)).toBe(false);
  });

  it('diff keeps existing photos (and their moderation), creates new ones, removes the rest', () => {
    const d = diffWorkPhotos(
      [
        { id: 'p1', url: IMG(1) },
        { id: 'p2', url: IMG(2) },
      ],
      [IMG(3), IMG(1)],
    );
    expect(d.keep).toEqual([{ id: 'p1', sortOrder: 1 }]);
    expect(d.create).toEqual([{ url: IMG(3), sortOrder: 0 }]);
    expect(d.remove).toEqual(['p2']);
  });

  it('public groups: only offered services, in their order, hidden photos and empty groups dropped', () => {
    const rows = [
      row('scaffolding', [{ id: 'a' }, { id: 'b', hidden: true }], 'سقالات برج 12 دورًا'),
      row('installation', [{ id: 'c', sortOrder: 2 }, { id: 'd', sortOrder: 1 }]),
      row('civil-works', [{ id: 'e', hidden: true }]),
      row('repair', [{ id: 'f' }]),
    ];
    const groups = publicWorkGroups(rows, ['installation', 'scaffolding', 'civil-works'], '[مخفي]');
    expect(groups.map((g) => g.category.id)).toEqual(['installation', 'scaffolding']);
    expect(groups[0].photos.map((p) => p.id)).toEqual(['d', 'c']);
    expect(groups[1].photos.map((p) => p.id)).toEqual(['a']);
    expect(groups[1].caption).toBe('سقالات برج 12 دورًا');
  });

  it('public captions are contact-masked', () => {
    const [g] = publicWorkGroups([row('repair', [{ id: 'x' }], 'كلمني 01012345678')], ['repair'], '[مخفي]');
    expect(g.caption).not.toContain('01012345678');
  });
});

describe('ProviderWorksService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let categories: { assertUsable: jest.Mock };
  let svc: ProviderWorksService;

  beforeEach(() => {
    process.env.BACKEND_URL = BASE;
    prisma = createMockPrisma(['user', 'serviceProviderProfile', 'serviceProviderService', 'providerWork', 'providerWorkPhoto']);
    categories = { assertUsable: jest.fn(async (ids: string[]) => ids) };
    svc = new ProviderWorksService(prisma as any, categories as any);
    prisma.serviceProviderProfile.findUnique.mockResolvedValue({ countryCode: 'EG' });
  });

  const technician = { locale: 'ar', proType: 'TECHNICIAN', declaredRole: 'TECHNICIAN', countryCode: 'EG', _count: { verifications: 1 } };

  it('a plain owner cannot keep works (403)', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...technician, proType: null, declaredRole: 'OWNER', _count: { verifications: 0 } });
    await expect(svc.save('u1', 'cat', { photos: [IMG(1)] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.providerWork.upsert).not.toHaveBeenCalled();
  });

  it('refuses photos that are not our uploads (MEDIA_NOT_ALLOWED)', async () => {
    prisma.user.findUnique.mockResolvedValue(technician);
    await expect(svc.save('u1', 'cat', { photos: ['https://evil.example/x.jpg'] })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.providerWork.upsert).not.toHaveBeenCalled();
  });

  it('saves caption + photos for a usable service (category checked for my country)', async () => {
    prisma.user.findUnique.mockResolvedValue(technician);
    prisma.providerWork.upsert.mockResolvedValue({ id: 'w1', photos: [{ id: 'p1', url: IMG(1) }] });
    prisma.providerWork.findMany.mockResolvedValue([row('cat', [{ id: 'p1' }, { id: 'p2' }], 'سقالات')]);
    const out = await svc.save('u1', 'cat', { caption: ' سقالات ', photos: [IMG(2), IMG(1)] });
    expect(categories.assertUsable).toHaveBeenCalledWith(['cat'], 'EG');
    expect(prisma.providerWork.upsert.mock.calls[0][0]).toMatchObject({ create: { userId: 'u1', categoryId: 'cat', caption: 'سقالات' } });
    expect(prisma.providerWorkPhoto.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { sortOrder: 1 } });
    expect(prisma.providerWorkPhoto.createMany).toHaveBeenCalledWith({ data: [{ workId: 'w1', url: IMG(2), sortOrder: 0 }] });
    expect(out).toMatchObject({ id: 'w-cat', caption: 'سقالات' });
  });

  it('an empty save removes the service works', async () => {
    prisma.user.findUnique.mockResolvedValue(technician);
    prisma.providerWork.deleteMany.mockResolvedValue({ count: 1 });
    await expect(svc.save('u1', 'cat', { caption: '', photos: [] })).resolves.toEqual({ deleted: true, categoryId: 'cat' });
    expect(prisma.providerWork.upsert).not.toHaveBeenCalled();
  });

  it('offers: one group per provider user for the job service, hidden photos never', async () => {
    prisma.providerWork.findMany.mockResolvedValue([
      { ...row('repair', [{ id: 'a' }, { id: 'b', hidden: true }]), userId: 'u1' },
      { ...row('repair', [{ id: 'c', hidden: true }]), userId: 'u2' },
    ]);
    const m = await svc.forOffers(['u1', 'u2', 'u1'], 'repair', '[x]');
    expect(m.get('u1')?.photos.map((p) => p.id)).toEqual(['a']);
    expect(m.has('u2')).toBe(false);
    expect(prisma.providerWork.findMany.mock.calls[0][0].where).toEqual({ userId: { in: ['u1', 'u2'] }, categoryId: 'repair' });
  });

  it('admin hides and unhides a photo; 404 for an unknown one', async () => {
    prisma.providerWorkPhoto.updateMany.mockResolvedValueOnce({ count: 1 });
    const now = new Date('2026-12-08T10:00:00Z');
    await expect(svc.adminHidePhoto('p1', 'admin1', ' غير لائقة ', now)).resolves.toEqual({ id: 'p1', hidden: true });
    expect(prisma.providerWorkPhoto.updateMany).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { hiddenAt: now, hiddenById: 'admin1', hiddenReason: 'غير لائقة' } });
    prisma.providerWorkPhoto.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(svc.adminUnhidePhoto('nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});
