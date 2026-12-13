/**
 * Measures the gate inputs from what already exists — never a new tracker:
 *  - first-offer latency and supplier response rate: GrowthKpisService.report
 *    (docs/ANALYTICS.md «مؤشرات النمو»), last 30 days, all countries;
 *  - active traders with a confirmed deal: market_deals BOUGHT (the customer's
 *    own answer) against traders who sent an offer, last 90 days;
 *  - ops SLA: the admin inbox queues older than `approvals.slaHours`.
 * Every reader fails soft: an unreadable source is `null` ("no data"), never a pass.
 */
import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GrowthKpisService } from '../growth/growth-kpis.service';
import { OpsInboxService } from '../admin/ops-inbox.service';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import { APPROVALS_KEYS, isOverdue } from '../ops/approvals-rules';
import { DEFAULT_GATE_CONFIG, GATE_KEYS, GateConfig, GateMetrics } from './monetization-gates';

const logger = new Logger('MonetizationMetrics');
export const DEAL_WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;
const n = (v: unknown) => Number(v ?? 0);

export async function readGateConfig(prisma: PrismaService): Promise<GateConfig> {
  try {
    const v = await readRegistryNumbers(prisma as any, Object.values(GATE_KEYS));
    return {
      maxFirstOfferMedianMinutes: v[GATE_KEYS.maxFirstOfferMedianMinutes],
      minResponseRatePct: v[GATE_KEYS.minResponseRatePct],
      minTradersWithDealPct: v[GATE_KEYS.minTradersWithDealPct],
      maxOpsOverdueQueues: v[GATE_KEYS.maxOpsOverdueQueues],
      minSample: v[GATE_KEYS.minSample],
    };
  } catch {
    return DEFAULT_GATE_CONFIG;
  }
}

export async function collectGateMetrics(prisma: PrismaService, now = new Date()): Promise<GateMetrics> {
  const out: GateMetrics = {
    firstOfferMedianMinutes: null,
    firstOfferSample: 0,
    responseRatePct: null,
    dispatches: 0,
    activeTraders: 0,
    tradersWithDeal: 0,
    opsOverdueQueues: null,
    opsOverdueKeys: [],
  };

  try {
    const report = await new GrowthKpisService(prisma).report({}, now);
    out.firstOfferMedianMinutes = report.requests.firstOfferMinutes.median;
    out.firstOfferSample = report.requests.firstOfferMinutes.sample;
    out.responseRatePct = report.traders.responseRatePct;
    out.dispatches = report.traders.dispatches;
  } catch (err) {
    logger.warn(`growth KPIs unavailable: ${(err as Error).message}`);
  }

  try {
    const since = new Date(now.getTime() - DEAL_WINDOW_DAYS * DAY_MS);
    const [active, withDeal] = await Promise.all([
      prisma.$queryRaw<Array<{ c: unknown }>>(Prisma.sql`SELECT COUNT(DISTINCT traderId) AS c FROM part_offers WHERE source = 'TRADER' AND hiddenAt IS NULL AND createdAt >= ${since}`),
      prisma.$queryRaw<Array<{ c: unknown }>>(Prisma.sql`
        SELECT COUNT(DISTINCT d.traderId) AS c
        FROM market_deals d
        WHERE d.market = 'OPEN' AND d.outcome = 'BOUGHT' AND d.traderId IS NOT NULL AND d.answeredAt >= ${since}
          AND d.traderId IN (SELECT traderId FROM part_offers WHERE source = 'TRADER' AND hiddenAt IS NULL AND createdAt >= ${since})`),
    ]);
    out.activeTraders = n(active[0]?.c);
    out.tradersWithDeal = n(withDeal[0]?.c);
  } catch (err) {
    logger.warn(`deal coverage unavailable: ${(err as Error).message}`);
  }

  try {
    const sla = (await readRegistryNumbers(prisma as any, [APPROVALS_KEYS.slaHours] as const))[APPROVALS_KEYS.slaHours];
    const { items } = await new OpsInboxService(prisma).getInbox(now);
    if (items.length > 0) {
      const late = items.filter((i) => isOverdue(i.oldestAgeHours, sla));
      out.opsOverdueQueues = late.length;
      out.opsOverdueKeys = late.map((i) => i.key);
    }
  } catch (err) {
    logger.warn(`ops inbox unavailable: ${(err as Error).message}`);
  }
  return out;
}
