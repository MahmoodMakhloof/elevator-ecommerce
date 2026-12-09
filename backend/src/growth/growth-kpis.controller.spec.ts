import 'reflect-metadata';
import * as XLSX from 'xlsx';
import { AdminGrowthKpisController } from './growth-kpis.controller';
import { buildGrowthWorkbook } from './growth-export';

describe('growth KPI permissions', () => {
  it('is ADMIN-only behind JWT + roles guards', () => {
    expect(Reflect.getMetadata('roles', AdminGrowthKpisController)).toEqual(['ADMIN']);
    const guards = Reflect.getMetadata('__guards__', AdminGrowthKpisController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });
});

describe('growth workbook', () => {
  const report: any = {
    window: { from: '2026-11-10', to: '2026-12-09', days: 30 },
    filters: { countryCode: 'EG', regionId: null, categoryId: null },
    truncated: false, rowCap: 20000,
    requests: { target: { offers: 2, minutes: 120 }, total: 10, settled: 8, pending: 2, reachedTarget: 5, reachedTargetPct: 62.5, withOffer: 7, firstOfferMinutes: { median: 30, p90: 90, sample: 7 }, noOffer: 1, noOfferPct: 12.5, weekly: [{ week: '2026-12-07', requests: 4, settled: 2, reachedTarget: 1, reachedTargetPct: 50 }] },
    returning: { cohort: 5, windows: [{ days: 30, eligible: 3, returned: 1, returnedPct: 33.3 }] },
    sources: { totals: [{ channel: 'QR', requests: 3, signups: 2 }], cost: [{ countryCode: 'EG', channel: 'ADS', campaign: '=HYPERLINK("x")', currency: 'EGP', spend: 100, requests: 4, costPerRequest: 25 }] },
    concierge: {
      funnel: { firstOfferMinutes: 60, contactsAvailable: true,
        total: { key: 'ALL', contacts: 5, requests: 10, withOffer: 7, withOfferPct: 70, fastFirst: 4, fastFirstSettled: 8, fastFirstPct: 50, bought: 3, boughtPct: 30 },
        byChannel: [{ key: 'QR', contacts: null, requests: 3, withOffer: 2, withOfferPct: 66.7, fastFirst: 1, fastFirstSettled: 2, fastFirstPct: 50, bought: 1, boughtPct: 33.3 }],
        byRegion: [{ key: 'r1', nameAr: '=cmd', nameEn: 'X', contacts: null, requests: 3, withOffer: 2, withOfferPct: 66.7, fastFirst: 1, fastFirstSettled: 2, fastFirstPct: 50, bought: 1, boughtPct: 33.3 }],
        deals: { count: 3, withAmount: 3, value: [{ currency: 'EGP', amount: 100 }], average: [{ currency: 'EGP', amount: 33.33 }], conciergeCount: 1, conciergeValue: [], margin: [{ currency: 'EGP', amount: 10 }] } },
      replies: { link: { replies: 1, traders: 1, avgReplyMinutes: 5 }, app: { replies: 3, traders: 2, avgReplyMinutes: 40 }, linkSharePct: 25 },
    },
    traders: { active: 3, responseRatePct: 40, slowest: [{ trader: { id: 't', companyName: '+cmd', countryCode: 'EG' }, received: 5, answered: 3, responseRatePct: 60, avgReplyMinutes: 80 }] },
  };
  it('has the eight sheets and guards formula-like text', () => {
    const wb = XLSX.read(buildGrowthWorkbook(report), { type: 'buffer' });
    expect(wb.SheetNames).toHaveLength(8);
    const funnel = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['القمع'], { header: 1 });
    // the label is prefixed («محافظة: »), so user text can never start a formula
    expect(funnel.some((r) => r[0] === 'محافظة: =cmd')).toBe(true);
    const cost = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['التكلفة'], { header: 1 });
    expect(String(cost[1][2]).startsWith("'=")).toBe(true);
    const traders = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['التجار'], { header: 1 });
    expect(String(traders[1][0]).startsWith("'+")).toBe(true);
  });
});
