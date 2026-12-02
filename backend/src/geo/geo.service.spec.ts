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

  it('rounds money to the currency minor units', () => {
    expect(roundToCurrency(10.005, 3)).toBe(10.005);
    expect(roundToCurrency(10.0049, 2)).toBe(10);
    expect(roundToCurrency(1499.5, 0)).toBe(1500);
  });
});
