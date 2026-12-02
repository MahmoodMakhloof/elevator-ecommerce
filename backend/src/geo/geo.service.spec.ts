import { BadRequestException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { GeoService, roundToCurrency } from './geo.service';
import { DEFAULT_PRO_DOCS } from './countries.data';

/** Rows as Prisma returns them (vatRate is a Decimal: only its string form matters). */
const row = (over: Record<string, unknown> = {}) => ({
  code: 'EG',
  nameAr: 'مصر',
  nameEn: 'Egypt',
  translations: null,
  dialCode: '20',
  currency: 'EGP',
  currencyDecimals: 2,
  timezone: 'Africa/Cairo',
  vatRate: { toString: () => '14' },
  weekendDays: '5,6',
  isEnabled: true,
  proDocs: null,
  sortOrder: 0,
  ...over,
});

describe('GeoService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let geo: GeoService;

  beforeEach(() => {
    prisma = createMockPrisma(['country', 'region']);
    prisma.country.findMany.mockResolvedValue([
      row(),
      row({ code: 'SA', nameAr: 'السعودية', nameEn: 'Saudi Arabia', dialCode: '966', currency: 'SAR', timezone: 'Asia/Riyadh', isEnabled: false, sortOrder: 1, weekendDays: '5,6' }),
      row({ code: 'KW', nameEn: 'Kuwait', currency: 'KWD', currencyDecimals: 3, isEnabled: true, sortOrder: 2, weekendDays: '5,x,9', proDocs: { COMPANY: ['COMMERCIAL_REGISTER'] } }),
    ]);
    geo = new GeoService(prisma as any);
  });

  describe('listing', () => {
    it('lists only enabled countries by default, all of them for the admin', async () => {
      expect((await geo.countries()).map((c) => c.code)).toEqual(['EG', 'KW']);
      expect((await geo.countries(true)).map((c) => c.code)).toEqual(['EG', 'SA', 'KW']);
    });

    it('caches the table (one query for several reads)', async () => {
      await geo.countries();
      await geo.countries(true);
      await geo.country('sa');
      expect(prisma.country.findMany).toHaveBeenCalledTimes(1);
    });

    it('normalises a row: numeric VAT, valid weekend days only, default documents per type', async () => {
      const kw = (await geo.country('kw'))!;
      expect(kw.vatRate).toBe(14);
      expect(kw.weekendDays).toEqual([5]);
      expect(kw.currencyDecimals).toBe(3);
      expect(kw.proDocs).toEqual({ TECHNICIAN: [...DEFAULT_PRO_DOCS.TECHNICIAN], COMPANY: ['COMMERCIAL_REGISTER'] });
      const eg = (await geo.country('EG'))!;
      expect(eg.weekendDays).toEqual([5, 6]);
      expect(eg.proDocs).toEqual({ TECHNICIAN: [...DEFAULT_PRO_DOCS.TECHNICIAN], COMPANY: [...DEFAULT_PRO_DOCS.COMPANY] });
    });

    it('finds a country case-insensitively, null for unknown or empty codes', async () => {
      expect((await geo.country('eg'))?.code).toBe('EG');
      expect(await geo.country('ZZ')).toBeNull();
      expect(await geo.country('')).toBeNull();
      expect(await geo.country(undefined)).toBeNull();
    });

    it('accepts requests only in enabled countries', async () => {
      await expect(geo.enabledCountry('eg')).resolves.toMatchObject({ code: 'EG' });
      await expect(geo.enabledCountry('SA')).rejects.toBeInstanceOf(BadRequestException);
      await expect(geo.enabledCountry('ZZ')).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('enable / disable (admin)', () => {
    it('enables a country and drops the cache so the change is visible at once', async () => {
      prisma.country.update.mockResolvedValue({});
      prisma.country.findMany
        .mockResolvedValueOnce([row(), row({ code: 'SA', isEnabled: false })])
        .mockResolvedValueOnce([row(), row({ code: 'SA', isEnabled: true })]);
      geo = new GeoService(prisma as any);
      expect((await geo.countries()).map((c) => c.code)).toEqual(['EG']);

      const updated = await geo.adminUpdateCountry('sa', { isEnabled: true });
      expect(prisma.country.update).toHaveBeenCalledWith({ where: { code: 'SA' }, data: { isEnabled: true } });
      expect(updated?.isEnabled).toBe(true);
      expect((await geo.countries()).map((c) => c.code)).toEqual(['EG', 'SA']);
    });

    it('disables a country: it leaves the public list', async () => {
      prisma.country.update.mockResolvedValue({});
      prisma.country.findMany
        .mockResolvedValueOnce([row()])
        .mockResolvedValueOnce([row({ isEnabled: false })]);
      geo = new GeoService(prisma as any);
      await geo.adminUpdateCountry('EG', { isEnabled: false });
      expect(prisma.country.update).toHaveBeenCalledWith({ where: { code: 'EG' }, data: { isEnabled: false } });
      expect(await geo.countries()).toEqual([]);
      await expect(geo.enabledCountry('EG')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('writes only the fields given', async () => {
      prisma.country.update.mockResolvedValue({});
      await geo.adminUpdateCountry('KW', { vatRate: 5, sortOrder: 3, proDocs: { TECHNICIAN: ['NATIONAL_ID'] } });
      expect(prisma.country.update).toHaveBeenCalledWith({
        where: { code: 'KW' },
        data: { vatRate: 5, sortOrder: 3, proDocs: { TECHNICIAN: ['NATIONAL_ID'] } },
      });
    });

    it('refuses unknown countries, types and document kinds', async () => {
      await expect(geo.adminUpdateCountry('ZZ', { isEnabled: true })).rejects.toBeInstanceOf(NotFoundException);
      await expect(geo.adminUpdateCountry('EG', { proDocs: { ADMIN: ['NATIONAL_ID'] } })).rejects.toBeInstanceOf(BadRequestException);
      await expect(geo.adminUpdateCountry('EG', { proDocs: { COMPANY: ['PASSPORT'] } })).rejects.toBeInstanceOf(BadRequestException);
      await expect(geo.adminUpdateCountry('EG', { proDocs: { COMPANY: 'TAX_CARD' as any } })).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.country.update).not.toHaveBeenCalled();
    });
  });

  describe('regions', () => {
    it('lists active regions of a known country, 404 otherwise', async () => {
      prisma.region.findMany.mockResolvedValue([{ id: 'r1', nameAr: 'المنوفية', nameEn: 'Monufia', translations: null }]);
      await expect(geo.regions('eg')).resolves.toHaveLength(1);
      expect(prisma.region.findMany.mock.calls[0][0].where).toEqual({ countryCode: 'EG', isActive: true });
      await expect(geo.regions('ZZ')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('checks a region belongs to the request country', async () => {
      await expect(geo.assertRegion('EG', undefined)).resolves.toBeNull();
      prisma.region.findFirst.mockResolvedValueOnce(null);
      await expect(geo.assertRegion('EG', 'riyadh-id')).rejects.toBeInstanceOf(BadRequestException);
      prisma.region.findFirst.mockResolvedValueOnce({ id: 'r1', nameAr: 'المنوفية', nameEn: 'Monufia' });
      await expect(geo.assertRegion('EG', 'r1')).resolves.toMatchObject({ id: 'r1' });
      expect(prisma.region.findFirst.mock.calls[1][0].where).toEqual({ id: 'r1', countryCode: 'EG', isActive: true });
    });

    it('reports a duplicate region as 400', async () => {
      prisma.region.create.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'P2002' }));
      await expect(geo.adminAddRegion('EG', 'القاهرة', 'Cairo')).rejects.toBeInstanceOf(BadRequestException);
      await expect(geo.adminAddRegion('ZZ', 'x', 'x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('detect', () => {
    it('suggests the CDN country when Montra serves it', async () => {
      await expect(geo.detect({ 'cf-ipcountry': 'kw' })).resolves.toEqual({ detected: 'KW', suggested: 'KW' });
    });

    it('falls back to the first enabled country for a disabled or foreign one', async () => {
      await expect(geo.detect({ 'cf-ipcountry': 'SA' })).resolves.toEqual({ detected: 'SA', suggested: 'EG' });
      await expect(geo.detect({ 'x-vercel-ip-country': ['DE'] })).resolves.toEqual({ detected: 'DE', suggested: 'EG' });
    });

    it('ignores the unknown / Tor markers and junk', async () => {
      await expect(geo.detect({ 'cf-ipcountry': 'XX' })).resolves.toEqual({ detected: null, suggested: 'EG' });
      await expect(geo.detect({ 'cf-ipcountry': 'T1' })).resolves.toEqual({ detected: null, suggested: 'EG' });
      await expect(geo.detect({ 'cf-ipcountry': 'Egypt' })).resolves.toEqual({ detected: null, suggested: 'EG' });
      await expect(geo.detect({})).resolves.toEqual({ detected: null, suggested: 'EG' });
    });
  });

  describe('commercial config', () => {
    it('exposes phone rule, payment methods and locale with code defaults', async () => {
      const eg = (await geo.country('EG'))!;
      expect(eg).toMatchObject({ mobilePattern: '^1[0125]\\d{8}$', phoneMinLength: 10, phoneMaxLength: 10, paymentMethods: ['BANK_TRANSFER'], defaultLocale: 'ar' });
      expect((await geo.country('SA'))!.paymentMethods).toEqual([]);
      await expect(geo.commerce('eg')).resolves.toEqual({
        code: 'EG', currency: 'EGP', currencyDecimals: 2, vatRate: 14, paymentMethods: ['BANK_TRANSFER'], storeEnabled: false, defaultLocale: 'ar',
      });
      await expect(geo.commerce('ZZ')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('writes validated commerce fields and refuses bad ones before any write', async () => {
      prisma.country.update.mockResolvedValue({});
      await geo.adminUpdateCountry('SA', { paymentMethods: ['BANK_TRANSFER'], defaultLocale: 'en', currency: 'sar', phoneMinLength: 9, phoneMaxLength: 9, mobilePattern: '^5\\d{8}$' });
      expect(prisma.country.update).toHaveBeenCalledWith({
        where: { code: 'SA' },
        data: { currency: 'SAR', mobilePattern: '^5\\d{8}$', phoneMinLength: 9, phoneMaxLength: 9, paymentMethods: ['BANK_TRANSFER'], defaultLocale: 'en' },
      });
      await expect(geo.adminUpdateCountry('SA', { mobilePattern: '5\\d' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(geo.adminUpdateCountry('SA', { paymentMethods: ['CARD'] })).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.country.update).toHaveBeenCalledTimes(1);
    });

    it('validates a phone against the country rule', async () => {
      await expect(geo.validatePhone('EG', '01012345678')).resolves.toMatchObject({ e164: '+201012345678', countryCode: 'EG' });
      await expect(geo.validatePhone('EG', '0101234567')).rejects.toBeInstanceOf(BadRequestException);
      // A valid Saudi number is not an Egyptian one.
      await expect(geo.validatePhone('EG', '+966512345678')).rejects.toBeInstanceOf(BadRequestException);
      await expect(geo.validatePhone('ZZ', '01012345678')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('falls back to Egypt for the VAT of an unknown country', async () => {
      await expect(geo.vatRate('ZZ')).resolves.toBe(14);
      await expect(geo.vatRate(null)).resolves.toBe(14);
    });
  });

  describe('regions as the single geography', () => {
    let p: ReturnType<typeof createMockPrisma>;
    let g: GeoService;
    beforeEach(() => {
      p = createMockPrisma(['country', 'region', 'section', 'sectionCountry', 'address', 'traderProfile']);
      p.country.findMany.mockResolvedValue([row({ storeEnabled: true }), row({ code: 'SA', nameEn: 'Saudi Arabia', storeEnabled: false })]);
      g = new GeoService(p as any);
    });

    it('lists checkout regions (store ships there) with their delivery zone', async () => {
      p.region.findMany.mockResolvedValue([{ id: 'r1', nameAr: 'القاهرة', nameEn: 'Cairo', translations: null, ordersEnabled: true, section: { id: 's1' } }]);
      await expect(g.regions('EG', { ordersEnabled: true })).resolves.toEqual([
        { id: 'r1', nameAr: 'القاهرة', nameEn: 'Cairo', translations: null, ordersEnabled: true, sectionId: 's1' },
      ]);
      expect(p.region.findMany.mock.calls[0][0].where).toEqual({
        countryCode: 'EG',
        isActive: true,
        ordersEnabled: true,
        section: { is: { isActive: true, ordersEnabled: true } },
      });
    });

    it('serves delivery zones in the legacy /sections shape, named after their region', async () => {
      p.section.findMany.mockResolvedValue([
        { id: 's2', regionId: null, name: 'Old', nameAr: null, countryId: 'c1', latitude: 1, longitude: 2, isActive: true, ordersEnabled: true, country: { code: 'EG' }, region: null },
        { id: 's1', regionId: 'r1', name: 'Fayoum', nameAr: 'الفيوم', countryId: 'c1', latitude: 3, longitude: 4, isActive: true, ordersEnabled: true, country: { code: 'EG' },
          region: { id: 'r1', nameAr: 'الفيوم', nameEn: 'Faiyum', isActive: true, ordersEnabled: true, sortOrder: 0 } },
        { id: 's3', regionId: 'r3', name: 'Closed', nameAr: null, countryId: 'c1', latitude: 3, longitude: 4, isActive: true, ordersEnabled: true, country: { code: 'EG' },
          region: { id: 'r3', nameAr: 'x', nameEn: 'Closed', isActive: true, ordersEnabled: false, sortOrder: 1 } },
      ]);
      const zones = await g.deliveryZones({ countryCode: 'eg', ordersEnabled: true });
      expect(zones.map((z) => z.id)).toEqual(['s1', 's2']);
      expect(zones[0]).toEqual({ id: 's1', regionId: 'r1', name: 'Faiyum', nameAr: 'الفيوم', countryCode: 'EG', countryId: 'c1', latitude: 3, longitude: 4, isActive: true, ordersEnabled: true });
      expect(p.section.findMany.mock.calls[0][0].where).toEqual({ isActive: true, ordersEnabled: true, country: { code: 'EG' } });
    });

    it('mirrors a region edit into its delivery zone', async () => {
      p.region.findUnique.mockResolvedValue({ id: 'r1' });
      p.region.update.mockResolvedValue({ id: 'r1', countryCode: 'EG', nameAr: 'الفيوم', nameEn: 'Faiyum', isActive: true, ordersEnabled: false, latitude: 29.3, longitude: 30.8 });
      p.section.findUnique.mockResolvedValue({ id: 's1' });
      await g.adminUpdateRegion('r1', { ordersEnabled: false });
      expect(p.section.update).toHaveBeenCalledWith({
        where: { id: 's1' },
        data: { name: 'Faiyum', nameAr: 'الفيوم', isActive: true, ordersEnabled: false, latitude: 29.3, longitude: 30.8 },
      });
      expect(p.section.create).not.toHaveBeenCalled();
    });

    it('creates the zone of a new store-country region that has coordinates', async () => {
      p.region.create.mockResolvedValue({ id: 'r9', countryCode: 'EG', nameAr: 'العاصمة الإدارية', nameEn: 'New Capital', isActive: true, ordersEnabled: true, latitude: 30.0, longitude: 31.7 });
      p.section.findUnique.mockResolvedValue(null);
      p.sectionCountry.findUnique.mockResolvedValue({ id: 'c1' });
      p.section.create.mockResolvedValue({ id: 's9' });
      await g.adminAddRegion('EG', 'العاصمة الإدارية', 'New Capital', { latitude: 30.0, longitude: 31.7 });
      expect(p.section.create).toHaveBeenCalledWith({
        data: { name: 'New Capital', nameAr: 'العاصمة الإدارية', isActive: true, ordersEnabled: true, latitude: 30.0, longitude: 31.7, countryId: 'c1', regionId: 'r9' },
        select: { id: true },
      });
    });

    it('creates no zone outside a store country or without coordinates', async () => {
      p.section.findUnique.mockResolvedValue(null);
      p.region.create.mockResolvedValueOnce({ id: 'r8', countryCode: 'SA', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true, latitude: 24.7, longitude: 46.7 });
      await g.adminAddRegion('SA', 'الرياض', 'Riyadh', { latitude: 24.7, longitude: 46.7 });
      p.region.create.mockResolvedValueOnce({ id: 'r7', countryCode: 'EG', nameAr: 'س', nameEn: 'X', isActive: true, latitude: null, longitude: null });
      await g.adminAddRegion('EG', 'س', 'X');
      expect(p.section.create).not.toHaveBeenCalled();
    });

    it('will not delete a region a zone or addresses use', async () => {
      p.region.findUnique.mockResolvedValueOnce({ id: 'r1', section: { id: 's1' }, _count: { partRequests: 0, addresses: 0, traders: 0 } });
      await expect(g.adminDeleteRegion('r1')).rejects.toThrow(/deactivate/);
      p.region.findUnique.mockResolvedValueOnce({ id: 'r2', section: null, _count: { partRequests: 0, addresses: 2, traders: 0 } });
      await expect(g.adminDeleteRegion('r2')).rejects.toThrow(/deactivate/);
      expect(p.region.delete).not.toHaveBeenCalled();
    });

    it('refuses to give a region a second zone', async () => {
      p.section.findUnique.mockImplementation(async (a: any) =>
        a.where.id ? { id: 's2', country: { code: 'EG' } } : { id: 's1' },
      );
      p.region.findUnique.mockResolvedValue({ id: 'r1', countryCode: 'EG' });
      await expect(g.adminLinkSection('s2', 'r1')).rejects.toThrow(/already has a delivery zone/);
      p.region.findUnique.mockResolvedValue({ id: 'r1', countryCode: 'SA' });
      await expect(g.adminLinkSection('s2', 'r1')).rejects.toBeInstanceOf(BadRequestException);
      expect(p.section.update).not.toHaveBeenCalled();
    });

    it('maps legacy governorate texts to regions (Egypt by default, the trader country for traders)', async () => {
      p.region.findMany.mockImplementation(async (a: any) =>
        a.where.countryCode === 'EG'
          ? [{ id: 'r-fay', countryCode: 'EG', nameAr: 'الفيوم', nameEn: 'Faiyum' }, { id: 'r-cai', countryCode: 'EG', nameAr: 'القاهرة', nameEn: 'Cairo' }]
          : [{ id: 'r-riy', countryCode: 'SA', nameAr: 'الرياض', nameEn: 'Riyadh' }],
      );
      p.address.findMany.mockResolvedValue([{ id: 'a1', governorate: 'Fayoum' }, { id: 'a2', governorate: 'Atlantis' }]);
      p.traderProfile.findMany.mockResolvedValue([{ id: 't1', governorate: 'الرياض', countryCode: 'SA' }]);
      const report = await g.backfillRegions();
      expect(p.address.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { regionId: 'r-fay' } });
      expect(p.address.update).toHaveBeenCalledTimes(1);
      expect(p.traderProfile.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { regionId: 'r-riy' } });
      expect(report).toEqual([
        { table: 'address', scanned: 2, matched: 1 },
        { table: 'traderProfile', scanned: 1, matched: 1 },
      ]);
      await expect(g.resolveRegionId('EG', 'محافظة القاهرة')).resolves.toBe('r-cai');
    });
  });

  it('rounds money to the currency minor units', () => {
    expect(roundToCurrency(10.005, 3)).toBe(10.005);
    expect(roundToCurrency(10.0049, 2)).toBe(10);
    expect(roundToCurrency(1499.5, 0)).toBe(1500);
  });
});
