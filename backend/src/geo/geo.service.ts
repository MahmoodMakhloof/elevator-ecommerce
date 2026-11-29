import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PRO_DOCS, PRO_DOC_KINDS } from './countries.data';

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
  proDocs: Record<'TECHNICIAN' | 'COMPANY', string[]>;
}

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
      proDocs: {
        TECHNICIAN: docs.TECHNICIAN?.length ? docs.TECHNICIAN : [...DEFAULT_PRO_DOCS.TECHNICIAN],
        COMPANY: docs.COMPANY?.length ? docs.COMPANY : [...DEFAULT_PRO_DOCS.COMPANY],
      },
    };
  }

  async countries(includeDisabled = false): Promise<CountryView[]> {
    if (!this.cache || Date.now() - this.cache.at > CACHE_MS) {
      const rows = await this.prisma.country.findMany({ orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }] });
      this.cache = { at: Date.now(), countries: rows.map((r) => this.toView(r)) };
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

  async regions(countryCode: string) {
    const c = await this.country(countryCode);
    if (!c) throw new NotFoundException('Unknown country');
    return this.prisma.region.findMany({
      where: { countryCode: c.code, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      select: { id: true, nameAr: true, nameEn: true, translations: true },
    });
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
    data: { isEnabled?: boolean; vatRate?: number; proDocs?: Record<string, string[]>; sortOrder?: number },
  ) {
    const c = await this.country(code);
    if (!c) throw new NotFoundException('Unknown country');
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
        ...(data.vatRate !== undefined ? { vatRate: data.vatRate } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.proDocs ? { proDocs: data.proDocs as Prisma.InputJsonValue } : {}),
      },
    });
    this.cache = null;
    return this.country(c.code);
  }

  async adminAddRegion(countryCode: string, nameAr: string, nameEn: string) {
    const c = await this.country(countryCode);
    if (!c) throw new NotFoundException('Unknown country');
    try {
      return await this.prisma.region.create({ data: { countryCode: c.code, nameAr, nameEn } });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('This region already exists');
      throw err;
    }
  }
}

/** Rounds to the currency's minor units (3 for KWD, 0 for IQD). */
export function roundToCurrency(amount: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(amount * f) / f;
}
