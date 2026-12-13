/**
 * KPI gates for opening a profit switch (docs/MONTRA_BUSINESS_MODEL.md §8
 * decisions 1–2): the earliest date AND readiness gates, advisory not blocking.
 * Pure: the numbers come from monetization-metrics.ts, the thresholds from
 * settings (`monetization.gate.*`, hypotheses until the pilot gives baselines).
 *
 * "No data" is a result of its own and never counts as a pass: a gate with too
 * small a sample says so instead of guessing.
 */
import type { GateId, SwitchPlanEntry } from './profit-switch-rules';

export type GateStatus = 'PASS' | 'FAIL' | 'NO_DATA';

export interface GateConfig {
  maxFirstOfferMedianMinutes: number;
  minResponseRatePct: number;
  minTradersWithDealPct: number;
  maxOpsOverdueQueues: number;
  minSample: number;
}

export const DEFAULT_GATE_CONFIG: GateConfig = {
  maxFirstOfferMedianMinutes: 60,
  minResponseRatePct: 40,
  minTradersWithDealPct: 20,
  maxOpsOverdueQueues: 0,
  minSample: 20,
};

export const GATE_KEYS = {
  maxFirstOfferMedianMinutes: 'monetization.gate.maxFirstOfferMedianMinutes',
  minResponseRatePct: 'monetization.gate.minResponseRatePct',
  minTradersWithDealPct: 'monetization.gate.minTradersWithDealPct',
  maxOpsOverdueQueues: 'monetization.gate.maxOpsOverdueQueues',
  minSample: 'monetization.gate.minSample',
} as const;

/** Raw numbers, as measured now. `null` = could not be measured. */
export interface GateMetrics {
  firstOfferMedianMinutes: number | null;
  /** Requests that got a first offer in the window. */
  firstOfferSample: number;
  responseRatePct: number | null;
  /** Dispatches in the window. */
  dispatches: number;
  /** Traders who sent at least one offer in the deal window. */
  activeTraders: number;
  /** Of those, traders with at least one confirmed deal (customer BOUGHT) in the window. */
  tradersWithDeal: number;
  /** Ops queues whose oldest item waited longer than approvals.slaHours; null when the inbox could not be read. */
  opsOverdueQueues: number | null;
  opsOverdueKeys: string[];
}

export interface GateResult {
  id: GateId;
  status: GateStatus;
  /** What was measured (null = no data). */
  value: number | null;
  sample: number;
  threshold: number;
  /** Direction of the threshold: the value must be `<=` or `>=` it. */
  op: '<=' | '>=';
  unit: 'minutes' | 'percent' | 'queues';
  labelAr: string;
  labelEn: string;
  detailAr: string;
  detailEn: string;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export function evaluateGates(m: GateMetrics, c: GateConfig): Record<GateId, GateResult> {
  const mk = (r: Omit<GateResult, 'status'> & { enough: boolean; ok: boolean }): GateResult => {
    const { enough, ok, ...rest } = r;
    return { ...rest, status: r.value === null || !enough ? 'NO_DATA' : ok ? 'PASS' : 'FAIL' };
  };
  const dealPct = pct(m.tradersWithDeal, m.activeTraders);
  return {
    firstOffer: mk({
      id: 'firstOffer', value: m.firstOfferMedianMinutes, sample: m.firstOfferSample, threshold: c.maxFirstOfferMedianMinutes, op: '<=', unit: 'minutes',
      labelAr: 'زمن أول عرض (الوسيط)', labelEn: 'Time to first offer (median)',
      detailAr: `أقل من ${c.maxFirstOfferMedianMinutes} دقيقة على ${c.minSample} طلبًا على الأقل`, detailEn: `At most ${c.maxFirstOfferMedianMinutes} minutes over at least ${c.minSample} requests`,
      enough: m.firstOfferSample >= c.minSample, ok: (m.firstOfferMedianMinutes ?? Infinity) <= c.maxFirstOfferMedianMinutes,
    }),
    responseRate: mk({
      id: 'responseRate', value: m.responseRatePct, sample: m.dispatches, threshold: c.minResponseRatePct, op: '>=', unit: 'percent',
      labelAr: 'نسبة رد الموردين على الطلبات', labelEn: 'Supplier response rate',
      detailAr: `${c.minResponseRatePct}% أو أكثر على ${c.minSample} إرسالية على الأقل`, detailEn: `At least ${c.minResponseRatePct}% over at least ${c.minSample} dispatches`,
      enough: m.dispatches >= c.minSample, ok: (m.responseRatePct ?? -1) >= c.minResponseRatePct,
    }),
    dealCoverage: mk({
      id: 'dealCoverage', value: dealPct, sample: m.activeTraders, threshold: c.minTradersWithDealPct, op: '>=', unit: 'percent',
      labelAr: 'تجار نشطون عندهم صفقة مؤكدة', labelEn: 'Active traders with a confirmed deal',
      detailAr: `${c.minTradersWithDealPct}% أو أكثر من التجار النشطين (آخر 90 يومًا، ${c.minSample} تاجرًا على الأقل)`, detailEn: `At least ${c.minTradersWithDealPct}% of active traders (last 90 days, at least ${c.minSample} traders)`,
      enough: m.activeTraders >= Math.min(c.minSample, 10), ok: (dealPct ?? -1) >= c.minTradersWithDealPct,
    }),
    opsSla: mk({
      id: 'opsSla', value: m.opsOverdueQueues, sample: m.opsOverdueQueues === null ? 0 : 1, threshold: c.maxOpsOverdueQueues, op: '<=', unit: 'queues',
      labelAr: 'مهلة المراجعة في طوابير التشغيل', labelEn: 'Ops queue review deadline',
      detailAr: `ما يزيد عن ${c.maxOpsOverdueQueues} طابور تجاوز مهلة المراجعة`, detailEn: `No more than ${c.maxOpsOverdueQueues} queue(s) past the review deadline`,
      enough: m.opsOverdueQueues !== null, ok: (m.opsOverdueQueues ?? Infinity) <= c.maxOpsOverdueQueues,
    }),
  };
}

/** The earliest-open-date setting: empty = locked. */
export function dateState(raw: string | undefined, now: Date): { set: boolean; reached: boolean; date: string | null; daysLeft: number | null } {
  const v = String(raw ?? '').trim();
  if (!v) return { set: false, reached: false, date: null, daysLeft: null };
  const t = Date.parse(`${v}T00:00:00Z`);
  if (!Number.isFinite(t)) return { set: false, reached: false, date: null, daysLeft: null };
  return { set: true, reached: now.getTime() >= t, date: v, daysLeft: Math.ceil((t - now.getTime()) / 86_400_000) };
}

export function validateEarliestOpenDate(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)
    ? null
    : 'التاريخ يجب أن يكون بصيغة YYYY-MM-DD (مثال: 2027-09-01)';
}

export interface SwitchReadiness {
  /** Date reached AND every gate of this switch passes AND it is payable. */
  ready: boolean;
  dateOk: boolean;
  gateStatus: 'ALL_PASS' | 'SOME_FAIL' | 'NO_DATA';
  failing: GateId[];
  noData: GateId[];
  /** Human reasons the switch is not ready (Arabic), empty when ready. */
  unmetAr: string[];
  unmetEn: string[];
}

export function evaluateSwitch(
  entry: Pick<SwitchPlanEntry, 'gates'>,
  gates: Record<GateId, GateResult>,
  date: ReturnType<typeof dateState>,
  payable: boolean,
): SwitchReadiness {
  const failing = entry.gates.filter((g) => gates[g].status === 'FAIL');
  const noData = entry.gates.filter((g) => gates[g].status === 'NO_DATA');
  const unmetAr: string[] = [];
  const unmetEn: string[] = [];
  if (!date.set) {
    unmetAr.push('لم يُحدَّد «أقرب تاريخ للفتح» بعد (الافتراضي: مقفول)');
    unmetEn.push('The earliest open date is not set (default: locked)');
  } else if (!date.reached) {
    unmetAr.push(`لم يحن التاريخ (${date.date}) — باقي ${date.daysLeft} يومًا`);
    unmetEn.push(`The date (${date.date}) has not arrived — ${date.daysLeft} day(s) left`);
  }
  for (const g of failing) {
    unmetAr.push(`مؤشر لم يتحقق: ${gates[g].labelAr}`);
    unmetEn.push(`Gate not met: ${gates[g].labelEn}`);
  }
  for (const g of noData) {
    unmetAr.push(`لا توجد بيانات كافية: ${gates[g].labelAr}`);
    unmetEn.push(`Not enough data: ${gates[g].labelEn}`);
  }
  if (!payable) {
    unmetAr.push('لا توجد وسيلة دفع جاهزة (سعر أو رسم غير محدد)');
    unmetEn.push('No way to pay yet (price or fee not set)');
  }
  const dateOk = date.set && date.reached;
  return {
    ready: dateOk && failing.length === 0 && noData.length === 0 && payable,
    dateOk,
    gateStatus: failing.length ? 'SOME_FAIL' : noData.length ? 'NO_DATA' : 'ALL_PASS',
    failing,
    noData,
    unmetAr,
    unmetEn,
  };
}
