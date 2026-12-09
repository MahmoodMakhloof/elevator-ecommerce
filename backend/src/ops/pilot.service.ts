import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { t } from '../i18n/i18n';
import { registerSettingsCacheReset, resetSettingsCaches } from '../settings/settings-cache-registry';
import { guardOwnedSettingsWrite, readOwnedSettingsVersion } from '../settings/settings-write-guard';
import { toSafeCsv } from '../common/export/spreadsheet-safe';
import {
  OPEN_SCOPE, PILOT_SECTIONS, PILOT_SETTING_KEYS, PilotScope, PilotSection, areaDecision, cleanWaitlistPhone, isSectionOpen,
  parseHiddenSections, parsePilotScope, parseRegions,
} from './pilot-rules';

const CACHE_MS = 30_000;
let cache: { at: number; value: PilotScope } | null = null;
registerSettingsCacheReset(() => {
  cache = null;
});

export interface WaitlistInput {
  countryCode: string;
  regionId?: string | null;
  city?: string | null;
  phone: string;
  name?: string | null;
  section?: string | null;
  note?: string | null;
}

/**
 * Pilot scope (docs/PILOT.md): which sections are open, where requests are
 * accepted, and the waitlist for everyone outside. With nothing configured
 * every section is open everywhere, so a fresh install behaves as before.
 */
@Injectable()
export class PilotService {
  private readonly logger = new Logger(PilotService.name);

  constructor(private readonly prisma: PrismaService) {}

  async scope(fresh = false): Promise<PilotScope> {
    if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value;
    try {
      const rows = await this.prisma.systemSetting.findMany({
        where: { key: { in: Object.values(PILOT_SETTING_KEYS) } },
        select: { key: true, value: true },
      });
      const value = parsePilotScope(Object.fromEntries(rows.map((r) => [r.key, r.value])));
      cache = { at: Date.now(), value };
      return value;
    } catch (err) {
      // Fail open: a settings hiccup must never close the site.
      this.logger.warn(`Pilot scope unreadable, everything stays open: ${(err as Error).message}`);
      return OPEN_SCOPE;
    }
  }

  /** Throws a friendly 403 when the section is hidden or the place is outside the pilot. */
  async assertOpen(section: PilotSection, place: { countryCode?: string | null; regionId?: string | null }, locale?: string | null): Promise<void> {
    const scope = await this.scope();
    if (!isSectionOpen(scope, section)) {
      throw new ForbiddenException({ statusCode: 403, code: 'PILOT_SECTION_CLOSED', section, message: t(locale, 'pilot.section.closed') });
    }
    const area = areaDecision(scope, place.countryCode, place.regionId);
    if (area !== 'OPEN') {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'PILOT_OUT_OF_AREA',
        section,
        countryCode: place.countryCode ?? null,
        regionId: place.regionId ?? null,
        waitlist: true,
        message: t(locale, 'pilot.area.closed'),
      });
    }
  }

  /** What the site and the apps need to hide sections (public, no personal data). */
  async publicScope() {
    const s = await this.scope();
    return { sections: PILOT_SECTIONS.map((key) => ({ key, open: isSectionOpen(s, key) })), hiddenSections: s.hiddenSections, regions: s.regions };
  }

  async joinWaitlist(input: WaitlistInput, userId: string | null, locale: string | null) {
    const phone = cleanWaitlistPhone(input.phone);
    if (!phone) throw new BadRequestException({ statusCode: 400, code: 'PILOT_WAITLIST_PHONE', message: t(locale, 'pilot.waitlist.phone') });
    const countryCode = String(input.countryCode ?? '').trim().toUpperCase();
    const section = input.section && (PILOT_SECTIONS as readonly string[]).includes(input.section) ? input.section : null;
    const data = {
      regionId: input.regionId || null,
      city: input.city?.trim().slice(0, 100) || null,
      name: input.name?.trim().slice(0, 120) || null,
      section,
      note: input.note?.trim().slice(0, 500) || null,
      userId,
      locale: locale === 'en' ? 'en' : 'ar',
    };
    // One row per phone and country: asking again just refreshes what they want.
    await this.prisma.pilotWaitlistLead.upsert({
      where: { phone_countryCode: { phone, countryCode } },
      create: { phone, countryCode, ...data },
      update: { ...data, contactedAt: null },
    });
    return { ok: true };
  }

  // ── admin ───────────────────────────────────────────────────────────────

  async adminScope() {
    const scope = await this.scope(true);
    const version = await readOwnedSettingsVersion(this.prisma as any, Object.values(PILOT_SETTING_KEYS));
    const countries = await this.prisma.country.findMany({
      where: { isEnabled: true },
      select: { code: true, nameAr: true, nameEn: true, regions: { where: { isActive: true }, select: { id: true, nameAr: true, nameEn: true }, orderBy: { sortOrder: 'asc' } } },
      orderBy: { sortOrder: 'asc' },
    });
    return { ...scope, sections: PILOT_SECTIONS, countries, version };
  }

  async writeScope(patch: { hiddenSections?: unknown; regions?: unknown; expectedVersion?: string }, adminId: string) {
    const planned: Array<{ key: string; value: string }> = [];
    if (patch.hiddenSections !== undefined) {
      planned.push({ key: PILOT_SETTING_KEYS.hiddenSections, value: JSON.stringify(parseHiddenSections(JSON.stringify(patch.hiddenSections ?? []))) });
    }
    if (patch.regions !== undefined) {
      planned.push({ key: PILOT_SETTING_KEYS.regions, value: JSON.stringify(parseRegions(JSON.stringify(patch.regions ?? {}))) });
    }
    await guardOwnedSettingsWrite(this.prisma as any, planned, patch.expectedVersion, 'PUT /admin/pilot');
    for (const { key, value } of planned) {
      await this.prisma.systemSetting.upsert({
        where: { key },
        create: { key, value, label: key, category: 'pilot', updatedBy: adminId },
        update: { value, updatedBy: adminId },
      });
    }
    cache = null;
    resetSettingsCaches();
    return this.adminScope();
  }

  async waitlist(q: { countryCode?: string; contacted?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(q.limit) || 50));
    const where = {
      ...(q.countryCode ? { countryCode: q.countryCode.toUpperCase() } : {}),
      ...(q.contacted === '1' ? { contactedAt: { not: null } } : q.contacted === '0' ? { contactedAt: null } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.pilotWaitlistLead.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.pilotWaitlistLead.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async markContacted(id: string, contacted: boolean) {
    await this.prisma.pilotWaitlistLead.update({ where: { id }, data: { contactedAt: contacted ? new Date() : null } });
    return { ok: true };
  }

  async waitlistCsv(countryCode?: string): Promise<string> {
    const rows = await this.prisma.pilotWaitlistLead.findMany({
      where: countryCode ? { countryCode: countryCode.toUpperCase() } : {},
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });
    const regionIds = [...new Set(rows.map((r) => r.regionId).filter(Boolean))] as string[];
    const regions = regionIds.length ? await this.prisma.region.findMany({ where: { id: { in: regionIds } }, select: { id: true, nameAr: true } }) : [];
    const name = new Map(regions.map((r) => [r.id, r.nameAr]));
    return toSafeCsv(
      ['createdAt', 'countryCode', 'region', 'city', 'phone', 'name', 'section', 'note', 'contactedAt'],
      rows.map((r) => [r.createdAt.toISOString(), r.countryCode, r.regionId ? name.get(r.regionId) ?? r.regionId : '', r.city, r.phone, r.name, r.section, r.note, r.contactedAt?.toISOString() ?? '']),
    );
  }
}
