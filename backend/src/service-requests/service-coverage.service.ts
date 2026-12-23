import { BadRequestException, Injectable } from '@nestjs/common';
import { ServiceType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsFacadeService } from '../settings/settings-facade.service';
import { readServicesConfig } from './service-settings';
import { toDecimal, toNumber } from '../common/money.util';
import { t } from '../i18n/i18n';

const SERVICE_TYPES: ServiceType[] = [
  'NEW_INSTALLATION',
  'REPAIR',
  'MAINTENANCE_CONTRACT',
  'MODERNIZATION',
];

export interface PublicCoverageRow {
  sectionId: string;
  name: string;
  nameAr: string | null;
  fee: number;
}

export interface ResolvedCoverage {
  section: { id: string; name: string; nameAr: string | null };
  fee: number;
}

export interface AdminCoverageRow {
  sectionId: string;
  name: string;
  nameAr: string | null;
  ordersEnabled: boolean;
  coverage: Array<{ type: ServiceType; isEnabled: boolean; inspectionFee: number | null }>;
}

export interface UpsertCoverageEntry {
  sectionId: string;
  type: ServiceType;
  isEnabled: boolean;
  inspectionFee?: number | null;
}

/**
 * Governorate coverage + per-governorate inspection pricing for the service
 * types. Sections (governorates) are the single source of truth — this
 * service only adds an enable flag and an optional fee override per
 * (section × type). A missing row means "not served".
 */
@Injectable()
export class ServiceCoverageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsFacadeService,
  ) {}

  /** Enabled coverage for `type`, joined to active sections, fee resolved, Arabic-name order. */
  async listPublic(type: ServiceType): Promise<PublicCoverageRow[]> {
    const { fees } = await readServicesConfig(this.settings);
    const rows = await this.prisma.serviceCoverage.findMany({
      where: { type, isEnabled: true, section: { isActive: true } },
      include: { section: true },
    });
    return rows
      .map((row) => ({
        sectionId: row.sectionId,
        name: row.section.name,
        nameAr: row.section.nameAr,
        fee: toNumber(row.inspectionFee ?? fees[type]),
      }))
      .sort((a, b) => (a.nameAr ?? a.name).localeCompare(b.nameAr ?? b.name, 'ar'));
  }

  /**
   * Resolve the fee to charge for a booking into `sectionId` for `type`.
   * Throws when the governorate isn't served (no row, the row is disabled,
   * or the section itself is inactive) — never silently falls back to the
   * global default in that case.
   */
  async resolveFee(sectionId: string, type: ServiceType): Promise<ResolvedCoverage> {
    const row = await this.prisma.serviceCoverage.findUnique({
      where: { sectionId_type: { sectionId, type } },
      include: { section: true },
    });
    if (!row || !row.isEnabled || !row.section.isActive) {
      throw new BadRequestException(t('ar', 'services.err.coverageClosed'));
    }
    const { fees } = await readServicesConfig(this.settings);
    const fee = toNumber(row.inspectionFee ?? fees[type]);
    return {
      section: { id: row.section.id, name: row.section.name, nameAr: row.section.nameAr },
      fee,
    };
  }

  /** Per type, the lowest resolved fee across enabled+active rows; null when a type has no coverage. */
  async minFees(): Promise<Record<ServiceType, number | null>> {
    const { fees } = await readServicesConfig(this.settings);
    const rows = await this.prisma.serviceCoverage.findMany({
      where: { isEnabled: true, section: { isActive: true } },
    });
    const result = {} as Record<ServiceType, number | null>;
    for (const type of SERVICE_TYPES) {
      const resolved = rows
        .filter((r) => r.type === type)
        .map((r) => toNumber(r.inspectionFee ?? fees[type]));
      result[type] = resolved.length ? Math.min(...resolved) : null;
    }
    return result;
  }

  /** Every active section × all four types for the admin grid — missing rows default to disabled/null. */
  async listAdmin(): Promise<AdminCoverageRow[]> {
    const [sections, rows] = await Promise.all([
      this.prisma.section.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      this.prisma.serviceCoverage.findMany(),
    ]);
    const byKey = new Map(rows.map((r) => [`${r.sectionId}:${r.type}`, r]));
    return sections.map((section) => ({
      sectionId: section.id,
      name: section.name,
      nameAr: section.nameAr,
      ordersEnabled: section.ordersEnabled,
      coverage: SERVICE_TYPES.map((type) => {
        const row = byKey.get(`${section.id}:${type}`);
        return {
          type,
          isEnabled: row?.isEnabled ?? false,
          inspectionFee: row?.inspectionFee != null ? toNumber(row.inspectionFee) : null,
        };
      }),
    }));
  }

  /** Bulk upsert of `{ sectionId, type, isEnabled, inspectionFee|null }`. */
  async upsertAdmin(entries: UpsertCoverageEntry[]): Promise<AdminCoverageRow[]> {
    if (entries.length === 0) {
      throw new BadRequestException('لا توجد تغييرات للحفظ');
    }

    // Validate every sectionId up front so an unknown id surfaces as a clean
    // 400 (mirrors SectionsService.updateTraderSections) instead of letting
    // the upsert below hit the FK constraint mid-transaction.
    const sectionIds = [...new Set(entries.map((e) => e.sectionId))];
    const found = await this.prisma.section.findMany({
      where: { id: { in: sectionIds } },
      select: { id: true },
    });
    const foundIds = new Set(found.map((s) => s.id));
    const missing = sectionIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(`محافظات غير معروفة: ${missing.join(', ')}`);
    }

    await this.prisma.$transaction(
      entries.map((e) =>
        this.prisma.serviceCoverage.upsert({
          where: { sectionId_type: { sectionId: e.sectionId, type: e.type } },
          create: {
            sectionId: e.sectionId,
            type: e.type,
            isEnabled: e.isEnabled,
            inspectionFee: e.inspectionFee != null ? toDecimal(e.inspectionFee) : null,
          },
          update: {
            isEnabled: e.isEnabled,
            inspectionFee: e.inspectionFee != null ? toDecimal(e.inspectionFee) : null,
          },
        }),
      ),
    );
    return this.listAdmin();
  }

  /** Toggle whether Montra ships parts orders to this governorate. */
  async setOrdersEnabled(sectionId: string, ordersEnabled: boolean): Promise<AdminCoverageRow[]> {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: { id: true },
    });
    if (!section) {
      throw new BadRequestException(t('ar', 'order.err.sectionUnknown'));
    }
    await this.prisma.section.update({ where: { id: sectionId }, data: { ordersEnabled } });
    return this.listAdmin();
  }
}
