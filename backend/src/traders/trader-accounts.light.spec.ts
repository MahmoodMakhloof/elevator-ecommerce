import { BadRequestException } from '@nestjs/common';
import { TraderAccountsService } from './trader-accounts.service';

function build() {
  const created: any[] = [];
  const prisma: any = {
    category: { count: jest.fn(async () => 1) },
    user: {
      findUnique: jest.fn(async () => null),
      create: jest.fn(async (args: any) => {
        created.push(args.data);
        return { id: 'u1', name: args.data.name, email: null, loginPhone: args.data.loginPhone, role: 'TRADER', traderProfile: { id: 't1', companyName: args.data.traderProfile.create.companyName, companySlug: 's', countryCode: 'EG' } };
      }),
    },
    traderProfile: { findUnique: jest.fn(async () => null) },
    systemSetting: { findMany: jest.fn(async () => []) },
  };
  const geo: any = { country: jest.fn(async () => ({ isEnabled: true, nameEn: 'Egypt' })) };
  const market: any = { queueBackfill: jest.fn(async () => undefined) };
  return { svc: new TraderAccountsService(prisma, geo, market), created };
}

describe('admin adds a light (WhatsApp-only) trader', () => {
  it('needs only name, phone, governorate and categories; marks it light; unusable password', async () => {
    const { svc, created } = build();
    const out: any = await svc.createTrader({ name: 'أبو أحمد', phone: '01012345678', countryCode: 'EG', governorate: 'القاهرة', interestCategoryIds: ['c1'], light: true } as any);
    expect(out.traderProfile.companyName).toBe('أبو أحمد');
    const data = created[0];
    expect(data.traderProfile.create.lightAt).toBeInstanceOf(Date);
    expect(data.traderProfile.create.governorate).toBe('القاهرة');
    expect(data.role).toBe('TRADER');
    // No email, and the password is a random hash nobody knows (they sign in with the phone code).
    expect(data.email).toBeNull();
    expect(String(data.password).length).toBeGreaterThan(20);
    expect(data.loginPhone).toBe('+201012345678');
  });

  it('a normal trader still needs a company name and is not marked light', async () => {
    const { svc, created } = build();
    await expect(svc.createTrader({ name: 'x', phone: '01012345678', countryCode: 'EG' } as any)).rejects.toBeInstanceOf(BadRequestException);
    await svc.createTrader({ name: 'x', companyName: 'Co', phone: '01012345678', countryCode: 'EG', interestCategoryIds: ['c1'] } as any);
    expect(created[0].traderProfile.create.lightAt).toBeUndefined();
  });
});
