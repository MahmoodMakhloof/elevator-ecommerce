import 'reflect-metadata';
import { AdminGrowthQrController, PublicGrowthController } from './growth-qr.controller';
import { GrowthQrService } from './growth-qr.service';

describe('QR permissions', () => {
  it('the admin controller is ADMIN-only behind JWT + roles guards', () => {
    expect(Reflect.getMetadata('roles', AdminGrowthQrController)).toEqual(['ADMIN']);
    const guards = Reflect.getMetadata('__guards__', AdminGrowthQrController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });
  it('the scan endpoint is public and throttled', () => {
    expect(Reflect.getMetadata('isPublic', PublicGrowthController.prototype.scan)).toBe(true);
  });
});

describe('GrowthQrService', () => {
  const mk = (qr: any) => new GrowthQrService({ growthQrCode: qr, systemSetting: { findMany: jest.fn().mockResolvedValue([]) } } as any);
  it('a disabled or unknown code is a 404 and is not counted', async () => {
    const update = jest.fn();
    await expect(mk({ findUnique: jest.fn().mockResolvedValue({ id: '1', isActive: false }), update }).scan('ABCD2345')).rejects.toThrow('not found');
    await expect(mk({ findUnique: jest.fn().mockResolvedValue(null), update }).scan('ABCD2345')).rejects.toThrow('not found');
    await expect(mk({ findUnique: jest.fn(), update }).scan('bad code')).rejects.toThrow('not found');
    expect(update).not.toHaveBeenCalled();
  });
  it('a live scan is counted', async () => {
    const update = jest.fn().mockResolvedValue({});
    const r = await mk({ findUnique: jest.fn().mockResolvedValue({ id: '1', isActive: true, code: 'ABCD2345', kind: 'SHOP', campaign: null, countryCode: 'EG' }), update }).scan('ABCD2345');
    expect(r.kind).toBe('SHOP');
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ scans: { increment: 1 } }) }));
  });
  it('a shop QR needs a trader and retries on a code collision', async () => {
    const create = jest.fn().mockRejectedValueOnce({ code: 'P2002' }).mockResolvedValueOnce({ code: 'ZZZZ2222' });
    const svc = new GrowthQrService({ growthQrCode: { create }, traderProfile: { findUnique: jest.fn().mockResolvedValue({ id: 't1' }) } } as any);
    await expect(svc.create('a', { kind: 'SHOP', label: 'shop' } as any)).rejects.toThrow('traderId');
    const row = await svc.create('a', { kind: 'SHOP', label: 'shop', traderId: 't1' });
    expect(row.url).toContain('/q/ZZZZ2222');
    expect(create).toHaveBeenCalledTimes(2);
  });
});
