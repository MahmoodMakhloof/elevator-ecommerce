import { BadRequestException } from '@nestjs/common';
import { Prisma, ServiceType } from '@prisma/client';
import { ServiceCoverageService } from './service-coverage.service';

const SECTION = { id: 's1', name: 'Cairo', nameAr: 'القاهرة', isActive: true };

function build(
  rows: any[] = [],
  sections: any[] = [SECTION],
  facadeValues: Record<string, string> = {
    'services.feeNewInstallation': '1500',
    'services.feeRepair': '650',
    'services.feeMaintenanceContract': '750',
    'services.feeModernization': '1000',
    'services.depositPercent': '30',
    'services.emergencyPhone': '',
    'contact.phonePrimary': '',
  },
) {
  const prisma: any = {
    serviceCoverage: {
      findUnique: jest.fn(async ({ where: { sectionId_type } }: any) =>
        rows.find(
          (r) => r.sectionId === sectionId_type.sectionId && r.type === sectionId_type.type,
        ) ?? null,
      ),
      findMany: jest.fn(async (args: any) => {
        if (!args?.where) return rows;
        return rows.filter((r) => {
          if (args.where.type && r.type !== args.where.type) return false;
          if (args.where.isEnabled !== undefined && r.isEnabled !== args.where.isEnabled) return false;
          if (args.where.section?.isActive !== undefined) {
            const section = sections.find((s) => s.id === r.sectionId);
            if (!section || section.isActive !== args.where.section.isActive) return false;
          }
          return true;
        });
      }),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const existing = rows.find(
          (r) => r.sectionId === where.sectionId_type.sectionId && r.type === where.sectionId_type.type,
        );
        return existing ? { ...existing, ...update } : { ...row(), ...create };
      }),
    },
    section: {
      findMany: jest.fn(async (args: any) => {
        const ids: string[] | undefined = args?.where?.id?.in;
        if (ids) return sections.filter((s) => ids.includes(s.id));
        return sections;
      }),
      findUnique: jest.fn(async ({ where }: any) => sections.find((s) => s.id === where.id) ?? null),
      update: jest.fn(async ({ where, data }: any) => {
        const section = sections.find((s) => s.id === where.id);
        if (!section) {
          const err: any = new Error('Record not found');
          err.code = 'P2025';
          throw err;
        }
        return { ...section, ...data };
      }),
    },
    $transaction: jest.fn(async (ops: any) => Promise.all(ops)),
  };
  const facade: any = {
    getValues: jest.fn(async () => facadeValues),
  };
  return { svc: new ServiceCoverageService(prisma, facade), prisma, facade };
}

function row(overrides: Partial<any> = {}) {
  return {
    id: 'c1',
    sectionId: 's1',
    type: 'REPAIR' as ServiceType,
    isEnabled: true,
    inspectionFee: null as Prisma.Decimal | null,
    section: SECTION,
    ...overrides,
  };
}

describe('ServiceCoverageService.resolveFee', () => {
  it('an explicit override wins over the settings default', async () => {
    const { svc, prisma } = build();
    prisma.serviceCoverage.findUnique.mockResolvedValueOnce(
      row({ inspectionFee: new Prisma.Decimal(900), section: SECTION }),
    );
    const result = await svc.resolveFee('s1', 'REPAIR');
    expect(result.fee).toBe(900);
    expect(result.section.id).toBe('s1');
  });

  it('a null override falls back to the settings default for that type', async () => {
    const { svc, prisma } = build();
    prisma.serviceCoverage.findUnique.mockResolvedValueOnce(
      row({ inspectionFee: null, type: 'REPAIR', section: SECTION }),
    );
    const result = await svc.resolveFee('s1', 'REPAIR');
    expect(result.fee).toBe(650);
  });

  it('throws when there is no coverage row for the governorate/type', async () => {
    const { svc } = build();
    await expect(svc.resolveFee('s1', 'REPAIR')).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.resolveFee('s1', 'REPAIR')).rejects.toThrow(/غير متاحة/);
  });

  it('throws when the coverage row is disabled', async () => {
    const { svc, prisma } = build();
    prisma.serviceCoverage.findUnique.mockResolvedValueOnce(
      row({ isEnabled: false, section: SECTION }),
    );
    await expect(svc.resolveFee('s1', 'REPAIR')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws when the section itself is inactive', async () => {
    const { svc, prisma } = build();
    prisma.serviceCoverage.findUnique.mockResolvedValueOnce(
      row({ section: { ...SECTION, isActive: false } }),
    );
    await expect(svc.resolveFee('s1', 'REPAIR')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ServiceCoverageService.minFees', () => {
  it('picks the lowest resolved fee per type across enabled+active rows', async () => {
    const sections = [
      { id: 's1', name: 'Cairo', nameAr: 'القاهرة', isActive: true },
      { id: 's2', name: 'Giza', nameAr: 'الجيزة', isActive: true },
    ];
    const rows = [
      row({ id: 'c1', sectionId: 's1', type: 'REPAIR', inspectionFee: new Prisma.Decimal(900) }),
      row({ id: 'c2', sectionId: 's2', type: 'REPAIR', inspectionFee: new Prisma.Decimal(400) }),
    ];
    const { svc } = build(rows, sections);
    const result = await svc.minFees();
    expect(result.REPAIR).toBe(400);
  });

  it('is null for a type with no coverage at all', async () => {
    const { svc } = build([]);
    const result = await svc.minFees();
    expect(result.MODERNIZATION).toBeNull();
  });

  it('falls back to the settings default when a covered row has no override', async () => {
    const sections = [{ id: 's1', name: 'Cairo', nameAr: 'القاهرة', isActive: true }];
    const rows = [row({ id: 'c1', sectionId: 's1', type: 'MAINTENANCE_CONTRACT', inspectionFee: null })];
    const { svc } = build(rows, sections);
    const result = await svc.minFees();
    expect(result.MAINTENANCE_CONTRACT).toBe(750);
  });
});

describe('ServiceCoverageService with a blanked services.feeRepair setting', () => {
  // An admin clearing the fee field in settings leaves a real DB row with
  // value "" — the registry default (500) must still be what every reader
  // resolves to, never 0.
  const blankedFacadeValues = {
    'services.feeNewInstallation': '1500',
    'services.feeRepair': '',
    'services.feeMaintenanceContract': '750',
    'services.feeModernization': '1000',
    'services.depositPercent': '30',
    'services.emergencyPhone': '',
    'contact.phonePrimary': '',
  };

  it('resolveFee falls back to the registry default (500), not 0, when the row has no override', async () => {
    const rows = [row({ sectionId: 's1', type: 'REPAIR', inspectionFee: null })];
    const { svc } = build(rows, [SECTION], blankedFacadeValues);
    const result = await svc.resolveFee('s1', 'REPAIR');
    expect(result.fee).toBe(500);
  });

  it('resolveFee still prefers a real per-governorate override over the blanked default', async () => {
    const rows = [row({ sectionId: 's1', type: 'REPAIR', inspectionFee: new Prisma.Decimal(650) })];
    const { svc } = build(rows, [SECTION], blankedFacadeValues);
    const result = await svc.resolveFee('s1', 'REPAIR');
    expect(result.fee).toBe(650);
  });

  it('minFees falls back to 500, not 0, for a covered row with no override', async () => {
    const rows = [row({ id: 'c1', sectionId: 's1', type: 'REPAIR', inspectionFee: null })];
    const { svc } = build(rows, [SECTION], blankedFacadeValues);
    const result = await svc.minFees();
    expect(result.REPAIR).toBe(500);
  });

  it('listPublic falls back to 500, not 0, for a covered row with no override', async () => {
    const rows = [row({ id: 'c1', sectionId: 's1', type: 'REPAIR', inspectionFee: null })];
    const { svc } = build(rows, [SECTION], blankedFacadeValues);
    const result = await svc.listPublic('REPAIR');
    expect(result).toEqual([{ sectionId: 's1', name: 'Cairo', nameAr: 'القاهرة', fee: 500 }]);
  });
});

describe('ServiceCoverageService.upsertAdmin', () => {
  it('rejects an unknown sectionId with a 400 instead of letting the FK constraint fail mid-transaction', async () => {
    const { svc, prisma } = build();
    await expect(
      svc.upsertAdmin([{ sectionId: 'does-not-exist', type: 'REPAIR', isEnabled: true, inspectionFee: null }]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('upserts every entry for a known sectionId', async () => {
    const { svc, prisma } = build();
    await svc.upsertAdmin([{ sectionId: 's1', type: 'REPAIR', isEnabled: true, inspectionFee: 900 }]);
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('rejects when the batch mixes a known section with an unknown one', async () => {
    const { svc } = build();
    await expect(
      svc.upsertAdmin([
        { sectionId: 's1', type: 'REPAIR', isEnabled: true, inspectionFee: null },
        { sectionId: 'ghost', type: 'REPAIR', isEnabled: true, inspectionFee: null },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ServiceCoverageService.setOrdersEnabled', () => {
  it('rejects an unknown sectionId with a 400 instead of letting Prisma P2025 bubble up as a 500', async () => {
    const { svc, prisma } = build();
    await expect(svc.setOrdersEnabled('does-not-exist', true)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.section.update).not.toHaveBeenCalled();
  });

  it('toggles a known section', async () => {
    const { svc, prisma } = build();
    await svc.setOrdersEnabled('s1', false);
    expect(prisma.section.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { ordersEnabled: false },
    });
  });
});
