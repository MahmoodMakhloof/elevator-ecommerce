import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { computeReadiness } from './monetization-readiness';
import { DealSignalCounts, summarizeDealSignals } from './deal-signals';

const DAY_MS = 86_400_000;
const n = (v: unknown) => Number(v ?? 0);

@Injectable()
export class MonetizationService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /admin/monetization/readiness: the panel (per switch: payable, date, gates, recommended order). */
  readiness(now = new Date()) {
    return computeReadiness(this.prisma, now);
  }

  /** GET /admin/monetization/deal-signals?days=&countryCode= — self-reported vs corroborated vs inferred (audit B-4). */
  async dealSignals(q: { days?: number; countryCode?: string }, now = new Date()) {
    const days = Math.min(365, Math.max(1, Math.floor(q.days ?? 30)));
    const since = new Date(now.getTime() - days * DAY_MS);
    const cc = q.countryCode ? Prisma.sql`AND d.countryCode = ${q.countryCode.toUpperCase()}` : Prisma.empty;
    const reqCc = q.countryCode ? Prisma.sql`AND r.countryCode = ${q.countryCode.toUpperCase()}` : Prisma.empty;
    const sold = (outcome: string) =>
      Prisma.sql`EXISTS (SELECT 1 FROM part_offer_contact_reveals rv JOIN part_offers o ON o.id = rv.offerId
                         WHERE o.requestId = d.requestId AND o.traderId = d.traderId AND rv.traderOutcome = ${outcome})`;

    const [self, corroborated, disputed, inferred, montra, reveals] = await Promise.all([
      this.prisma.$queryRaw<Array<{ c: unknown; withAmount: unknown }>>(Prisma.sql`
        SELECT COUNT(*) AS c, SUM(d.amount IS NOT NULL) AS withAmount FROM market_deals d
        WHERE d.market = 'OPEN' AND d.outcome = 'BOUGHT' AND d.source <> 'CONCIERGE' AND d.answeredAt >= ${since} ${cc}`),
      this.prisma.$queryRaw<Array<{ c: unknown }>>(Prisma.sql`
        SELECT COUNT(*) AS c FROM market_deals d
        WHERE d.market = 'OPEN' AND d.outcome = 'BOUGHT' AND d.source <> 'CONCIERGE' AND d.answeredAt >= ${since} ${cc} AND ${sold('SOLD')}`),
      this.prisma.$queryRaw<Array<{ c: unknown }>>(Prisma.sql`
        SELECT COUNT(*) AS c FROM market_deals d
        WHERE d.market = 'OPEN' AND d.outcome = 'BOUGHT' AND d.source <> 'CONCIERGE' AND d.answeredAt >= ${since} ${cc} AND ${sold('NOT_SOLD')}`),
      this.prisma.$queryRaw<Array<{ c: unknown }>>(Prisma.sql`
        SELECT COUNT(*) AS c
        FROM part_offer_contact_reveals rv
        JOIN part_offers o ON o.id = rv.offerId
        JOIN part_requests r ON r.id = o.requestId
        WHERE rv.traderOutcome = 'SOLD' AND rv.traderReportedAt >= ${since} ${reqCc}
          AND NOT EXISTS (SELECT 1 FROM market_deals d WHERE d.requestId = o.requestId AND d.outcome = 'BOUGHT' AND d.traderId = o.traderId)`),
      this.prisma.$queryRaw<Array<{ c: unknown }>>(Prisma.sql`
        SELECT COUNT(*) AS c FROM market_deals d
        WHERE d.market = 'OPEN' AND d.outcome = 'BOUGHT' AND d.source = 'CONCIERGE' AND d.answeredAt >= ${since} ${cc}`),
      this.prisma.$queryRaw<Array<{ c: unknown; noSignal: unknown }>>(Prisma.sql`
        SELECT COUNT(*) AS c,
               SUM(rv.traderOutcome IS NULL AND NOT EXISTS (SELECT 1 FROM market_deals d WHERE d.requestId = o.requestId)) AS noSignal
        FROM part_offer_contact_reveals rv
        JOIN part_offers o ON o.id = rv.offerId
        JOIN part_requests r ON r.id = o.requestId
        WHERE rv.createdAt >= ${since} ${reqCc}`),
    ]);

    const counts: DealSignalCounts = {
      selfReported: n(self[0]?.c),
      selfReportedWithAmount: n(self[0]?.withAmount),
      corroborated: n(corroborated[0]?.c),
      disputed: n(disputed[0]?.c),
      inferredTraderOnly: n(inferred[0]?.c),
      montraFulfilled: n(montra[0]?.c),
      reveals: n(reveals[0]?.c),
      revealsNoSignal: n(reveals[0]?.noSignal),
    };
    return { generatedAt: now.toISOString(), window: { days, from: since.toISOString().slice(0, 10) }, countryCode: q.countryCode?.toUpperCase() ?? null, ...summarizeDealSignals(counts) };
  }
}
