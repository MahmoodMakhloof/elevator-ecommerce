import { createMockPrisma } from '../../../test/helpers/prisma.mock';
import { CompanyCardService } from './company-card.service';
import { CARD_MAX_CHARS } from './company-facts';

const LINK = 'https://ipn.eg/S/montra/instapay/AbC123';
const VALUES: Record<string, string> = {
  'company.name': 'Montra',
  'company.website': 'montralift.com',
  'contact.phonePrimary': '+201016180477',
  'contact.whatsapp': '201016180477',
  'contact.email': 'info@montralift.com',
  'contact.businessHours': 'السبت - الخميس، 9 ص إلى 6 م',
  'services.feeRepair': '600',
};
const bank = (over: Record<string, unknown> = {}) => ({
  bankName: 'بنك مصر',
  accountName: 'Montra',
  accountNumber: '123',
  iban: '',
  instapay: '',
  instapayLink: LINK,
  notes: '',
  isConfigured: true,
  ...over,
});

describe('CompanyCardService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let settings: { getValues: jest.Mock };
  let paymentOptions: { getPaymentOptions: jest.Mock };
  let service: CompanyCardService;
  let now: number;

  beforeEach(() => {
    now = Date.parse('2026-09-26T12:00:00Z');
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    prisma = createMockPrisma(['systemSetting']);
    prisma.systemSetting.findMany.mockResolvedValue([
      { key: 'return_window_days', value: '14' },
      { key: 'cabin_deposit_percent', value: '0.4' },
      { key: 'order_deposit_hold_hours', value: '72' },
    ]);
    prisma.systemSetting.findUnique.mockResolvedValue(null); // shipping_class_rates unset
    settings = {
      getValues: jest.fn(async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, VALUES[k] ?? '']))),
    };
    paymentOptions = {
      getPaymentOptions: jest.fn().mockResolvedValue({ depositEnabled: true, depositPercent: 0.25, bank: bank() }),
    };
    service = new CompanyCardService(prisma as any, settings as any, paymentOptions as any);
  });

  afterEach(() => jest.restoreAllMocks());

  it('builds the card from live settings and payment options', async () => {
    const card = await service.getCompanyCard();
    expect(card).toContain('## بطاقة Montra');
    expect(card).toContain('https://montralift.com');
    expect(card).toContain('عربون 25%');
    expect(card).toContain(LINK);
    expect(card).toContain('14 يوم');
  });

  it('services: the open market unless the admin switch turns managed bookings on', async () => {
    const res = (await service.getCompanyInfo({ topic: 'services' })) as { text: string };
    expect(res.text).toContain('مش بتركّب ولا بتصين بنفسها');
    expect(res.text).not.toContain('ج.م');
  });

  it('reads service fees through readServicesConfig (stored value, else registry default)', async () => {
    prisma.systemSetting.findUnique.mockImplementation(async ({ where }: any) => (where.key === 'services.managedEnabled' ? { value: '1' } : null));
    const res = await service.getCompanyInfo({ topic: 'services' });
    expect(res).toMatchObject({ topic: 'services' });
    const text = (res as { text: string }).text;
    expect(text).toContain('إصلاح عطل: 600 ج.م');
    expect(text).toContain('تركيب مصعد جديد: 1,500 ج.م');
  });

  it('drops an InstaPay link that fails isValidInstapayLink, and says nothing about a deposit when it is off', async () => {
    paymentOptions.getPaymentOptions.mockResolvedValue({
      depositEnabled: false,
      depositPercent: 0,
      bank: bank({ instapayLink: 'http://evil.example/pay', isConfigured: false }),
    });
    const card = await service.getCompanyCard();
    expect(card).not.toContain('evil.example');
    expect(card).not.toContain('عربون');
  });

  it('survives a null bank from payment options', async () => {
    paymentOptions.getPaymentOptions.mockResolvedValue({ depositEnabled: true, depositPercent: 0.25, bank: null });
    const res = await service.getCompanyInfo({ topic: 'payment' });
    expect((res as { text: string }).text).toContain('بتظهر في صفحة الطلب');
  });

  it('caches the facts for 5 minutes', async () => {
    await service.getCompanyCard();
    await service.getCompanyInfo({ topic: 'contact' });
    expect(paymentOptions.getPaymentOptions).toHaveBeenCalledTimes(1);

    now += CompanyCardService.TTL_MS - 1;
    await service.getCompanyCard();
    expect(paymentOptions.getPaymentOptions).toHaveBeenCalledTimes(1);

    now += 2;
    await service.getCompanyCard();
    expect(paymentOptions.getPaymentOptions).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failed load', async () => {
    paymentOptions.getPaymentOptions.mockRejectedValueOnce(new Error('db down'));
    await expect(service.getCompanyCard()).rejects.toThrow('db down');
    await expect(service.getCompanyCard()).resolves.toContain('## بطاقة');
  });

  it('refuses an unknown topic with the list of valid ones', async () => {
    expect(await service.getCompanyInfo({ topic: 'prices' })).toEqual({
      error: 'unknown topic; use one of: payment, shipping, returns_warranty, quotes, services, used_market, cabins, studio, projects, platform, join, contact',
    });
    expect(await service.getCompanyInfo({})).toHaveProperty('error');
  });

  it('falls back to Montra and the default site when settings are blank', async () => {
    settings.getValues.mockImplementation(async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, ''])));
    const card = await service.getCompanyCard();
    expect(card).toContain('## بطاقة Montra');
    expect(card).toContain('https://montralift.com');
  });

  it('keeps an invalid InstaPay link out of the payment topic and deposit-off out of every topic', async () => {
    paymentOptions.getPaymentOptions.mockResolvedValue({
      depositEnabled: false,
      depositPercent: 0,
      bank: bank({ instapayLink: 'http://evil.example/pay' }),
    });
    const res = (await service.getCompanyInfo({ topic: 'payment' })) as { text: string };
    expect(res.text).not.toContain('evil.example');
    expect(res.text).not.toContain('عربون');
    expect(res.text).toContain('بالمبلغ كامل');
  });

  it('falls back to the default return window when the stored one is 0 or not numeric', async () => {
    for (const value of ['0', 'abc']) {
      service = new CompanyCardService(prisma as any, settings as any, paymentOptions as any);
      prisma.systemSetting.findMany.mockResolvedValue([{ key: 'return_window_days', value }]);
      const card = await service.getCompanyCard();
      expect(card).toContain('14 يوم');
      expect(card).not.toContain('خلال 0 يوم');
    }
  });

  it('exposes the site URL the card links use', async () => {
    expect(await service.getSiteUrl()).toBe((await service.getFacts()).siteUrl);
    expect(await service.getSiteUrl()).toMatch(/^https?:\/\//);
  });

  it('clamps very long admin text when building facts', async () => {
    settings.getValues.mockImplementation(async (keys: string[]) =>
      Object.fromEntries(keys.map((k) => [k, k === 'company.name' ? 'م'.repeat(500) : VALUES[k] ?? ''])),
    );
    const facts = await service.getFacts();
    expect(facts.name.length).toBeLessThanOrEqual(30);
    expect((await service.getCompanyCard()).length).toBeLessThanOrEqual(CARD_MAX_CHARS);
  });
});
