import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PRO_DOCS, PRO_DOC_KINDS } from './countries.data';
import { setCountryMobilePattern } from '../common/phone/international-phone';
import { parsePhone, ParsedPhone } from '../common/phone/international-phone';
import {
  nationalNumberMatches,
  readPaymentMethods,
  resolvePhoneRule,
  validateCommerceInput,
} from './commerce';
import { buildRegionIndex, matchRegion, RegionCandidate } from './region-match';

const CACHE_MS = 60_000;

export interface CountryView {
  code: string;
  nameAr: string;
  nameEn: string;
  translations: Prisma.JsonValue | null;
  dialCode: string;
  currency: string;
  currencyDecimals: number;
  timezone: string;
  vatRate: number;
  weekendDays: number[];
  isEnabled: boolean;
  /** The parts store ships here (catalogue checkout). Only EG for now. */
  storeEnabled: boolean;
  sortOrder: number;
  proDocs: Record<'TECHNICIAN' | 'COMPANY', string[]>;
  /** Mobile national-number regex (stored or the code default). */
  mobilePattern: string | null;
  phoneMinLength: number | null;
  phoneMaxLength: number | null;
  /** Checkout payment methods enabled in this country. */
  paymentMethods: string[];
  defaultLocale: string;
}

/** What a price display / checkout needs from a country. */
export interface CountryCommerce {
  code: string;
  currency: string;
  currencyDecimals: number;
  vatRate: number;
  paymentMethods: string[];
  storeEnabled: boolean;
  defaultLocale: string;
}

/** A delivery zone: the legacy Section of a region, in the shape /sections returned (id = section id). */
export interface DeliveryZone {
  id: string;
  regionId: string | null;
  name: string;
  nameAr: string | null;
  countryCode: string;
  countryId: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  ordersEnabled: boolean;
}

/**
 * Tables whose `governorate` text is mapped to `regionId` by backfillRegions().
 * Legacy systems being archived (quote requests, project awarding…) are left out.
 */
const GOVERNORATE_TABLES = [
  'address',
  'traderProfile',
  'completedProject',
  'maintenanceSubscription',
  'serviceRequest',
] as const;

/** Headers CDNs/proxies set with the visitor's country (first match wins). */
const COUNTRY_HEADERS = ['cf-ipcountry', 'x-country-code', 'x-vercel-ip-country', 'cloudfront-viewer-country'];

/**
 * Countries and regions. Read-mostly and tiny, so cached in memory for a
 * minute; an admin change is visible on every instance within that minute.
 */
@Injectable()
export class GeoService {
  private cache: { at: number; countries: CountryView[] } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private toView(c: any): CountryView {
    const phone = resolvePhoneRule(c);
    const docs = (c.proDocs ?? {}) as Partial<Record<'TECHNICIAN' | 'COMPANY', string[]>>;
    return {
      code: c.code,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      translations: c.translations ?? null,
      dialCode: c.dialCode,
      currency: c.currency,
      currencyDecimals: c.currencyDecimals,
      timezone: c.timezone,
      vatRate: Number(c.vatRate),
      weekendDays: String(c.weekendDays || '')
        .split(',')
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      isEnabled: c.isEnabled,
      storeEnabled: c.storeEnabled === true,
      sortOrder: c.sortOrder ?? 0,
      proDocs: {
        TECHNICIAN: docs.TECHNICIAN?.length ? docs.TECHNICIAN : [...DEFAULT_PRO_DOCS.TECHNICIAN],
        COMPANY: docs.COMPANY?.length ? docs.COMPANY : [...DEFAULT_PRO_DOCS.COMPANY],
      },
      mobilePattern: phone.mobilePattern,
      phoneMinLength: phone.phoneMinLength,
      phoneMaxLength: phone.phoneMaxLength,
      paymentMethods: readPaymentMethods(c.code, c.paymentMethods),
      defaultLocale: c.defaultLocale || 'ar',
    };
  }

  async countries(includeDisabled = false): Promise<CountryView[]> {
    if (!this.cache || Date.now() - this.cache.at > CACHE_MS) {
      const rows = await this.prisma.country.findMany({ orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }] });
      this.cache = { at: Date.now(), countries: rows.map((r) => this.toView(r)) };
      // Every parsePhone() (DTO validators included) follows the stored rule.
      for (const r of rows as any[]) setCountryMobilePattern(r.code, r.mobilePattern ?? null);
    }
    return includeDisabled ? this.cache.countries : this.cache.countries.filter((c) => c.isEnabled);
  }

  async country(code: string | null | undefined): Promise<CountryView | null> {
    if (!code) return null;
    const upper = code.toUpperCase();
    return (await this.countries(true)).find((c) => c.code === upper) ?? null;
  }

  /** A country that currently accepts requests, or 400. */
  async enabledCountry(code: string): Promise<CountryView> {
    const c = await this.country(code);
    if (!c || !c.isEnabled) throw new BadRequestException('Montra is not available in this country yet');
    return c;
  }

  /**
   * Active regions of a country. `ordersEnabled: true` keeps only those the
   * parts store ships to (checkout). Each carries `sectionId`, its delivery
   * zone (null when the region has none), for shipping estimates and orders.
   */
  async regions(countryCode: string, opts: { ordersEnabled?: boolean } = {}) {
    const c = await this.country(countryCode);
    if (!c) throw new NotFoundException('Unknown country');
    const rows = await this.prisma.region.findMany({
      where: {
        countryCode: c.code,
        isActive: true,
        ...(opts.ordersEnabled ? { ordersEnabled: true, section: { is: { isActive: true, ordersEnabled: true } } } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      select: {
        id: true,
        nameAr: true,
        nameEn: true,
        translations: true,
        ordersEnabled: true,
        section: { select: { id: true } },
      },
    });
    return rows.map(({ section, ...r }: any) => ({ ...r, ordersEnabled: r.ordersEnabled !== false, sectionId: section?.id ?? null }));
  }

  /** Currency, VAT, payment methods… of a country (404 when unknown). */
  async commerce(countryCode: string): Promise<CountryCommerce> {
    const c = await this.country(countryCode);
    if (!c) throw new NotFoundException('Unknown country');
    return {
      code: c.code,
      currency: c.currency,
      currencyDecimals: c.currencyDecimals,
      vatRate: c.vatRate,
      paymentMethods: c.paymentMethods,
      storeEnabled: c.storeEnabled,
      defaultLocale: c.defaultLocale,
    };
  }

  /** VAT % of a country, falling back to Egypt's (the store country) when unknown. */
  async vatRate(countryCode?: string | null): Promise<number> {
    const c = (await this.country(countryCode || 'EG')) ?? (await this.country('EG'));
    return c?.vatRate ?? 14;
  }

  /**
   * Parses a phone typed for `countryCode` and checks it against that
   * country's rule (pattern + national length). 400 with the rule otherwise.
   */
  async validatePhone(countryCode: string, input: unknown): Promise<ParsedPhone> {
    const c = await this.country(countryCode);
    if (!c) throw new BadRequestException('Unknown country');
    const parsed = parsePhone(input, c.code);
    const rule = { dialCode: c.dialCode, mobilePattern: c.mobilePattern, phoneMinLength: c.phoneMinLength, phoneMaxLength: c.phoneMaxLength };
    if (!parsed || parsed.countryCode !== c.code || !nationalNumberMatches(rule, parsed.national)) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'INVALID_PHONE',
        country: c.code,
        dialCode: c.dialCode,
        minLength: c.phoneMinLength,
        maxLength: c.phoneMaxLength,
        message: `Enter a valid ${c.nameEn} mobile number (+${c.dialCode})`,
      });
    }
    return parsed;
  }

  /**
   * Delivery zones (legacy Sections) in the shape GET /sections returned, so
   * checkout and trader coverage read them from the geo API. Names come from
   * the linked region when there is one.
   */
  async deliveryZones(opts: { countryCode?: string; ordersEnabled?: boolean; includeInactive?: boolean } = {}): Promise<DeliveryZone[]> {
    const rows = await this.prisma.section.findMany({
      where: {
        ...(opts.includeInactive ? {} : { isActive: true }),
        ...(opts.ordersEnabled ? { ordersEnabled: true } : {}),
        ...(opts.countryCode ? { country: { code: opts.countryCode.toUpperCase() } } : {}),
      },
      include: {
        country: { select: { code: true } },
        region: { select: { id: true, nameAr: true, nameEn: true, isActive: true, ordersEnabled: true, sortOrder: true } },
      },
      orderBy: { name: 'asc' },
    });
    return (rows as any[])
      .filter((s) => (opts.includeInactive ? true : !s.region || s.region.isActive))
      .filter((s) => (opts.ordersEnabled ? !s.region || s.region.ordersEnabled !== false : true))
      .sort((a, b) => (a.region?.sortOrder ?? 999) - (b.region?.sortOrder ?? 999))
      .map((s) => ({
        id: s.id,
        regionId: s.region?.id ?? s.regionId ?? null,
        name: s.region?.nameEn ?? s.name,
        nameAr: s.region?.nameAr ?? s.nameAr ?? null,
        countryCode: s.country?.code ?? '',
        countryId: s.countryId,
        latitude: s.latitude,
        longitude: s.longitude,
        isActive: s.isActive,
        ordersEnabled: s.ordersEnabled,
      }));
  }

  /** The delivery zone (section id) of a region, or null. */
  async zoneOfRegion(regionId: string | null | undefined): Promise<string | null> {
    if (!regionId) return null;
    const s = await this.prisma.section.findUnique({ where: { regionId }, select: { id: true } });
    return s?.id ?? null;
  }

  /** The region a free-text governorate names in a country (aliases and spelling variants included). */
  async resolveRegionId(countryCode: string | null | undefined, governorate: string | null | undefined): Promise<string | null> {
    if (!governorate) return null;
    const index = await this.regionIndex((countryCode || 'EG').toUpperCase());
    return matchRegion(index, governorate);
  }

  private regionIndexCache = new Map<string, { at: number; index: Map<string, string> }>();

  private async regionIndex(countryCode: string): Promise<Map<string, string>> {
    const hit = this.regionIndexCache.get(countryCode);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.index;
    const regions: RegionCandidate[] = await this.prisma.region.findMany({
      where: { countryCode },
      select: { id: true, countryCode: true, nameAr: true, nameEn: true },
    });
    const index = buildRegionIndex(regions);
    this.regionIndexCache.set(countryCode, { at: Date.now(), index });
    return index;
  }

  /** The region, checked to belong to the country, or 400. */
  async assertRegion(countryCode: string, regionId: string | undefined | null) {
    if (!regionId) return null;
    const r = await this.prisma.region.findFirst({
      where: { id: regionId, countryCode, isActive: true },
      select: { id: true, nameAr: true, nameEn: true },
    });
    if (!r) throw new BadRequestException('The region does not belong to the selected country');
    return r;
  }

  /**
   * Best guess of where the visitor is, from the CDN's country header, to
   * pre-select the request country. A hint only: the customer always chooses.
   */
  async detect(headers: Record<string, string | string[] | undefined>) {
    let guess: string | null = null;
    for (const h of COUNTRY_HEADERS) {
      const v = headers[h];
      const s = (Array.isArray(v) ? v[0] : v)?.trim().toUpperCase();
      if (s && /^[A-Z]{2}$/.test(s) && s !== 'XX' && s !== 'T1') {
        guess = s;
        break;
      }
    }
    const c = guess ? await this.country(guess) : null;
    return {
      /** Where the request seems to come from (any country, Arab or not). */
      detected: guess,
      /** Pre-select this: the detected country if Montra serves it, else the first enabled one. */
      suggested: c?.isEnabled ? c.code : (await this.countries())[0]?.code ?? null,
    };
  }

  async adminUpdateCountry(
    code: string,
    data: {
      isEnabled?: boolean;
      storeEnabled?: boolean;
      vatRate?: number;
      proDocs?: Record<string, string[]>;
      sortOrder?: number;
      weekendDays?: number[];
      currencyDecimals?: number;
      currency?: string;
      mobilePattern?: string | null;
      phoneMinLength?: number | null;
      phoneMaxLength?: number | null;
      paymentMethods?: string[];
      defaultLocale?: string;
    },
  ) {
    const c = await this.country(code);
    if (!c) throw new NotFoundException('Unknown country');
    let commerce: ReturnType<typeof validateCommerceInput>;
    try {
      commerce = validateCommerceInput(data);
    } catch (err: any) {
      throw new BadRequestException(err?.message ?? 'Invalid country settings');
    }
    if (data.proDocs) {
      for (const [type, kinds] of Object.entries(data.proDocs)) {
        if (type !== 'TECHNICIAN' && type !== 'COMPANY') throw new BadRequestException(`Unknown type ${type}`);
        if (!Array.isArray(kinds)) throw new BadRequestException(`Documents of ${type} must be a list`);
        for (const k of kinds) {
          if (!(PRO_DOC_KINDS as readonly string[]).includes(k)) throw new BadRequestException(`Unknown document ${k}`);
        }
      }
    }
    await this.prisma.country.update({
      where: { code: c.code },
      data: {
        ...(data.isEnabled !== undefined ? { isEnabled: data.isEnabled } : {}),
        ...(data.storeEnabled !== undefined ? { storeEnabled: data.storeEnabled } : {}),
        ...(data.vatRate !== undefined ? { vatRate: data.vatRate } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.proDocs ? { proDocs: data.proDocs as Prisma.InputJsonValue } : {}),
        ...(data.weekendDays ? { weekendDays: weekendDaysValue(data.weekendDays) } : {}),
        ...(data.currencyDecimals !== undefined ? { currencyDecimals: data.currencyDecimals } : {}),
        ...(commerce.currency !== undefined ? { currency: commerce.currency } : {}),
        ...(commerce.mobilePattern !== undefined ? { mobilePattern: commerce.mobilePattern } : {}),
        ...(commerce.phoneMinLength !== undefined ? { phoneMinLength: commerce.phoneMinLength } : {}),
        ...(commerce.phoneMaxLength !== undefined ? { phoneMaxLength: commerce.phoneMaxLength } : {}),
        ...(commerce.paymentMethods !== undefined ? { paymentMethods: commerce.paymentMethods as Prisma.InputJsonValue } : {}),
        ...(commerce.defaultLocale !== undefined ? { defaultLocale: commerce.defaultLocale } : {}),
      },
    });
    this.cache = null;
    return this.country(c.code);
  }

  async adminRegions(countryCode: string) {
    const c = await this.country(countryCode);
    if (!c) throw new NotFoundException('Unknown country');
    const rows = await this.prisma.region.findMany({
      where: { countryCode: c.code },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      select: {
        id: true,
        nameAr: true,
        nameEn: true,
        sortOrder: true,
        isActive: true,
        ordersEnabled: true,
        latitude: true,
        longitude: true,
        section: { select: { id: true, isActive: true, ordersEnabled: true, _count: { select: { traders: true } } } },
        _count: { select: { partRequests: true, addresses: true, traders: true } },
      },
    });
    return rows.map(({ _count, section, ...r }: any) => ({
      ...r,
      requestsCount: _count.partRequests,
      addressesCount: _count.addresses ?? 0,
      tradersCount: _count.traders ?? 0,
      sectionId: section?.id ?? null,
      coverageTradersCount: section?._count?.traders ?? 0,
    }));
  }

  async adminUpdateRegion(
    id: string,
    data: { nameAr?: string; nameEn?: string; sortOrder?: number; isActive?: boolean; ordersEnabled?: boolean; latitude?: number | null; longitude?: number | null },
  ) {
    const r = await this.prisma.region.findUnique({ where: { id }, select: { id: true } });
    if (!r) throw new NotFoundException('Region not found');
    let updated: any;
    try {
      updated = await this.prisma.region.update({
        where: { id },
        data: {
          ...(data.nameAr !== undefined ? { nameAr: data.nameAr } : {}),
          ...(data.nameEn !== undefined ? { nameEn: data.nameEn } : {}),
          ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          ...(data.ordersEnabled !== undefined ? { ordersEnabled: data.ordersEnabled } : {}),
          ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
          ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('This region already exists');
      throw err;
    }
    this.regionIndexCache.clear();
    await this.syncZone(updated);
    return updated;
  }

  /** Deletes an unused region; one that requests, addresses or a delivery zone use is deactivated instead (409). */
  async adminDeleteRegion(id: string) {
    const r: any = await this.prisma.region.findUnique({
      where: { id },
      select: { id: true, section: { select: { id: true } }, _count: { select: { partRequests: true, addresses: true, traders: true } } },
    });
    if (!r) throw new NotFoundException('Region not found');
    if (r._count.partRequests > 0) throw new ConflictException('Requests use this region: deactivate it instead');
    if (r.section || (r._count.addresses ?? 0) > 0 || (r._count.traders ?? 0) > 0) {
      throw new ConflictException('Addresses, traders or a delivery zone use this region: deactivate it instead');
    }
    await this.prisma.region.delete({ where: { id } });
    this.regionIndexCache.clear();
    return { id, deleted: true };
  }

  async adminAddRegion(
    countryCode: string,
    nameAr: string,
    nameEn: string,
    extra: { latitude?: number | null; longitude?: number | null; ordersEnabled?: boolean; sortOrder?: number } = {},
  ) {
    const c = await this.country(countryCode);
    if (!c) throw new NotFoundException('Unknown country');
    let created: any;
    try {
      created = await this.prisma.region.create({
        data: {
          countryCode: c.code,
          nameAr,
          nameEn,
          ...(extra.latitude != null ? { latitude: extra.latitude } : {}),
          ...(extra.longitude != null ? { longitude: extra.longitude } : {}),
          ...(extra.ordersEnabled !== undefined ? { ordersEnabled: extra.ordersEnabled } : {}),
          ...(extra.sortOrder !== undefined ? { sortOrder: extra.sortOrder } : {}),
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('This region already exists');
      throw err;
    }
    this.regionIndexCache.clear();
    await this.syncZone(created);
    return created;
  }

  /**
   * Keeps the region's delivery zone (legacy Section) in step with it: names,
   * coordinates, active and ordersEnabled. A store country's region with
   * coordinates gets a zone created when it has none, so shipping estimates
   * and trader coverage work for it. Never deletes a zone.
   */
  async syncZone(region: {
    id: string;
    countryCode: string;
    nameAr: string;
    nameEn: string;
    isActive: boolean;
    ordersEnabled?: boolean;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<string | null> {
    if (!this.prisma.section) return null;
    const existing = await this.prisma.section.findUnique({ where: { regionId: region.id }, select: { id: true } });
    const common = {
      name: region.nameEn,
      nameAr: region.nameAr,
      isActive: region.isActive,
      ordersEnabled: region.ordersEnabled !== false,
      ...(region.latitude != null ? { latitude: region.latitude } : {}),
      ...(region.longitude != null ? { longitude: region.longitude } : {}),
    };
    if (existing) {
      await this.prisma.section.update({ where: { id: existing.id }, data: common });
      return existing.id;
    }
    const country = await this.country(region.countryCode);
    if (!country?.storeEnabled || region.latitude == null || region.longitude == null) return null;
    const legacyCountry =
      (await this.prisma.sectionCountry.findUnique({ where: { code: country.code }, select: { id: true } })) ??
      (await this.prisma.sectionCountry.create({
        data: { code: country.code, name: country.nameEn, nameAr: country.nameAr, isActive: true },
        select: { id: true },
      }));
    const zone = await this.prisma.section.create({
      data: { ...common, latitude: region.latitude, longitude: region.longitude, countryId: legacyCountry.id, regionId: region.id },
      select: { id: true },
    });
    return zone.id;
  }

  /** Creates/refreshes the delivery zone of one region (admin button). 400 without coordinates in a store country. */
  async adminEnsureZone(regionId: string) {
    const r = await this.prisma.region.findUnique({ where: { id: regionId } });
    if (!r) throw new NotFoundException('Region not found');
    const country = await this.country(r.countryCode);
    if (!country?.storeEnabled) throw new BadRequestException('The store is closed in this country: open it first');
    if (r.latitude == null || r.longitude == null) throw new BadRequestException('Set the region coordinates first');
    const sectionId = await this.syncZone(r as any);
    return { regionId, sectionId };
  }

  /** Legacy sections not linked to a region yet (data cleanup after the migration). */
  async adminLegacySections() {
    const rows = await this.prisma.section.findMany({
      where: { regionId: null },
      include: { country: { select: { code: true } }, _count: { select: { traders: true, orders: true } } },
      orderBy: { name: 'asc' },
    });
    const out = [];
    for (const s of rows as any[]) {
      const code = s.country?.code ?? null;
      out.push({
        id: s.id,
        name: s.name,
        nameAr: s.nameAr,
        countryCode: code,
        isActive: s.isActive,
        ordersEnabled: s.ordersEnabled,
        tradersCount: s._count?.traders ?? 0,
        ordersCount: s._count?.orders ?? 0,
        suggestedRegionId: code ? (await this.resolveRegionId(code, s.nameAr)) ?? (await this.resolveRegionId(code, s.name)) : null,
      });
    }
    return out;
  }

  /** Links a legacy section to a region (or unlinks with null); a region has at most one zone. */
  async adminLinkSection(sectionId: string, regionId: string | null) {
    const s: any = await this.prisma.section.findUnique({ where: { id: sectionId }, include: { country: { select: { code: true } } } });
    if (!s) throw new NotFoundException('Section not found');
    if (regionId) {
      const r = await this.prisma.region.findUnique({ where: { id: regionId }, select: { id: true, countryCode: true } });
      if (!r) throw new NotFoundException('Region not found');
      if (s.country?.code && r.countryCode !== s.country.code) throw new BadRequestException('The region is in another country');
      const taken = await this.prisma.section.findUnique({ where: { regionId }, select: { id: true } });
      if (taken && taken.id !== sectionId) throw new ConflictException('This region already has a delivery zone');
    }
    await this.prisma.section.update({ where: { id: sectionId }, data: { regionId } });
    return { sectionId, regionId };
  }

  /**
   * Maps legacy `governorate` texts to `regionId` where it is still null
   * (idempotent; the migration did the exact-name pass). Rows of other
   * countries use their own country when the table has one (traders), Egypt
   * otherwise (addresses, maintenance… are Egypt-only today).
   * Service requests take the region of their section.
   */
  async backfillRegions(): Promise<{ table: string; scanned: number; matched: number }[]> {
    const report: { table: string; scanned: number; matched: number }[] = [];
    for (const table of GOVERNORATE_TABLES) {
      const model = (this.prisma as any)[table];
      if (!model?.findMany) continue;
      const withCountry = table === 'traderProfile';
      const rows: any[] = await model.findMany({
        where: { regionId: null },
        select: {
          id: true,
          governorate: true,
          ...(withCountry ? { countryCode: true } : {}),
          ...(table === 'serviceRequest' ? { section: { select: { regionId: true } } } : {}),
        },
        take: 5000,
      });
      let matched = 0;
      for (const row of rows) {
        const regionId =
          row.section?.regionId ?? (await this.resolveRegionId(withCountry ? row.countryCode : 'EG', row.governorate));
        if (!regionId) continue;
        await model.update({ where: { id: row.id }, data: { regionId } });
        matched++;
      }
      report.push({ table, scanned: rows.length, matched });
    }
    return report;
  }
}

/** Rounds to the currency's minor units (3 for KWD, 0 for IQD). */
export function roundToCurrency(amount: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(amount * f) / f;
}

/** [6, 5, 5] → "5,6": the stored form of weekend days (sorted, unique, 0–6). */
export function weekendDaysValue(days: number[]): string {
  return [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b).join(',');
}
