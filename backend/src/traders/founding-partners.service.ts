import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { addMonths, foundingGrant } from '../open-market/market-founding';
import { notifyMarket } from '../open-market/market-notify';
import { FOUNDING_KEYS, FoundingConfig, FoundingKind, capFor, decideGrant, kindsOf, monthsFor, resolveFoundingConfig } from './founding-partners';

const SLOT_RETRIES = 6;

export type GrantOutcome =
  | { granted: true; kind: FoundingKind; slot: number; until: Date | null }
  | { granted: false; kind: FoundingKind; reason: 'DISABLED' | 'ALREADY' | 'CAP_REACHED' };

/**
 * The founding-partners programme («الشركاء المؤسسون»): grants, revokes and the admin overview.
 *
 * A grant takes a numbered seat in `founding_slots` (unique per kind + country + number) in the same
 * transaction that flips the profile flag, so two simultaneous grants can never take the same seat
 * and the cap cannot be over-granted. Manual and automatic grants share the seats; a revoke frees one.
 */
@Injectable()
export class FoundingPartnersService {
  private readonly logger = new Logger(FoundingPartnersService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The programme settings (stored rows → founding.* with the legacy market.* fallbacks). */
  async config(): Promise<FoundingConfig> {
    const rows = await this.prisma.systemSetting.findMany({
      where: { key: { in: Object.values(FOUNDING_KEYS) } },
      select: { key: true, value: true },
    });
    return resolveFoundingConfig(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  }

  /**
   * Called when an account is approved (verified by an admin). Grants every kind the account can
   * hold while a seat is free. Never throws: approval must not fail because of the programme.
   */
  async autoAssignOnApproval(traderId: string, now = new Date()): Promise<GrantOutcome[]> {
    try {
      const config = await this.config();
      if (!(config.enabled && config.autoAssign)) return [];
      const trader = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { isSupplier: true, isCabinManufacturer: true } });
      if (!trader) return [];
      const out: GrantOutcome[] = [];
      for (const kind of kindsOf(trader)) out.push(await this.grant(traderId, kind, { auto: true, now, config }));
      return out;
    } catch (err) {
      this.logger.warn(`Founding auto-assign for ${traderId} failed: ${(err as Error).message}`);
      return [];
    }
  }

  /** Grant one kind. Manual grants throw when the country is full; automatic ones report it. */
  async grant(traderId: string, kind: FoundingKind, opts: { auto?: boolean; now?: Date; config?: FoundingConfig } = {}): Promise<GrantOutcome> {
    const auto = opts.auto === true;
    const now = opts.now ?? new Date();
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { id: true, countryCode: true, isSupplier: true, isCabinManufacturer: true, isFoundingTrader: true, isFoundingFactory: true },
    });
    if (!trader) throw new NotFoundException('Trader not found');
    if (kind === 'FACTORY' && !trader.isCabinManufacturer) throw new BadRequestException('Only a cabin factory can be a founding factory');
    if (kind === 'SUPPLIER' && !trader.isSupplier) throw new BadRequestException('Only a supplier can be a founding supplier');
    const already = kind === 'SUPPLIER' ? trader.isFoundingTrader : trader.isFoundingFactory;
    const config = opts.config ?? (await this.config());

    for (let attempt = 0; attempt < SLOT_RETRIES; attempt++) {
      const taken = (await this.prisma.foundingSlot.findMany({ where: { kind, countryCode: trader.countryCode }, select: { slot: true } })).map((r) => r.slot);
      const decision = decideGrant({ kind, auto, already, config, taken });
      if (decision.ok === false) {
        if (!auto && decision.reason === 'CAP_REACHED') {
          throw new BadRequestException(`Founding ${kind === 'SUPPLIER' ? 'supplier' : 'factory'} limit reached for ${trader.countryCode} (${capFor(kind, config)})`);
        }
        return { granted: false, kind, reason: decision.reason };
      }
      const slot = decision.slot;
      try {
        const until = await this.prisma.$transaction(async (tx) => {
          await tx.foundingSlot.create({ data: { kind, countryCode: trader.countryCode, slot, traderId, auto } });
          if (kind === 'FACTORY') {
            const end = addMonths(now, monthsFor('FACTORY', config));
            await tx.traderProfile.update({ where: { id: traderId }, data: { isFoundingFactory: true, foundingFactorySince: now, foundingFactoryUntil: end } });
            return end;
          }
          await tx.traderProfile.update({ where: { id: traderId }, data: { isFoundingTrader: true, foundingSince: now } });
          const plan = await tx.marketTraderPlan.findUnique({ where: { traderId }, select: { tier: true, subscribedUntil: true } });
          const g = foundingGrant(plan, now, monthsFor('SUPPLIER', config));
          if (g) {
            await tx.marketTraderPlan.upsert({
              where: { traderId },
              create: { traderId, tier: 'SUBSCRIBED', subscribedUntil: g.subscribedUntil },
              update: { tier: 'SUBSCRIBED', subscribedUntil: g.subscribedUntil, expiryNoticeFor: null },
            });
          }
          return g?.subscribedUntil ?? plan?.subscribedUntil ?? null;
        });
        await this.notifyGranted(traderId, kind, monthsFor(kind, config));
        return { granted: true, kind, slot, until };
      } catch (err) {
        if ((err as { code?: string })?.code === 'P2002') {
          // Someone took the seat (or this trader got it) between the read and the write: look again.
          const now2 = await this.prisma.foundingSlot.findFirst({ where: { traderId, kind }, select: { id: true } });
          if (now2) return { granted: false, kind, reason: 'ALREADY' };
          continue;
        }
        throw err;
      }
    }
    throw new BadRequestException('Could not take a founding seat, please retry');
  }

  /** Revoke one kind: clears the flag and frees the seat. The plan the supplier already has is left alone. */
  async revoke(traderId: string, kind: FoundingKind): Promise<{ revoked: boolean }> {
    const trader = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { id: true } });
    if (!trader) throw new NotFoundException('Trader not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.foundingSlot.deleteMany({ where: { traderId, kind } });
      await tx.traderProfile.update({
        where: { id: traderId },
        data: kind === 'FACTORY' ? { isFoundingFactory: false, foundingFactorySince: null, foundingFactoryUntil: null } : { isFoundingTrader: false, foundingSince: null },
      });
    });
    return { revoked: true };
  }

  private async notifyGranted(traderId: string, kind: FoundingKind, months: number): Promise<void> {
    if (kind === 'SUPPLIER') {
      await notifyMarket(this.prisma, { traderId }, 'market.founding.welcome', { months: String(months) }, '/dashboard/market/plan', { founding: true }).catch(() => undefined);
    } else {
      await notifyMarket(this.prisma, { traderId }, 'market.founding.factory.welcome', { months: String(months) }, '/dashboard', { foundingFactory: true }).catch(() => undefined);
    }
  }

  /** Admin overview: switches, seats used/total per kind per country, and every partner. */
  async overview() {
    const config = await this.config();
    const [slots, partners, countries, pool] = await Promise.all([
      this.prisma.foundingSlot.groupBy({ by: ['kind', 'countryCode'], _count: { _all: true } }),
      this.prisma.traderProfile.findMany({
        where: { OR: [{ isFoundingTrader: true }, { isFoundingFactory: true }] },
        select: {
          id: true,
          companyName: true,
          countryCode: true,
          isSupplier: true,
          isCabinManufacturer: true,
          isFoundingTrader: true,
          foundingSince: true,
          isFoundingFactory: true,
          foundingFactorySince: true,
          foundingFactoryUntil: true,
          foundingSlots: { select: { kind: true, auto: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.traderProfile.groupBy({ by: ['countryCode'], _count: { _all: true } }),
      // Approved accounts that could still be granted manually (the picker on the admin page).
      this.prisma.traderProfile.findMany({
        where: { isActive: true, isVerified: true, OR: [{ isSupplier: true, isFoundingTrader: false }, { isCabinManufacturer: true, isFoundingFactory: false }] },
        select: { id: true, companyName: true, countryCode: true, isSupplier: true, isCabinManufacturer: true, isFoundingTrader: true, isFoundingFactory: true },
        orderBy: { createdAt: 'asc' },
        take: 300,
      }),
    ]);
    const ids = partners.filter((p) => p.isFoundingTrader).map((p) => p.id);
    const plans = ids.length ? await this.prisma.marketTraderPlan.findMany({ where: { traderId: { in: ids } }, select: { traderId: true, subscribedUntil: true } }) : [];
    const planEnd = new Map(plans.map((p) => [p.traderId, p.subscribedUntil]));
    const codes = new Set<string>([...slots.map((s) => s.countryCode), ...countries.map((c) => c.countryCode)]);
    const used = (kind: FoundingKind, cc: string) => slots.find((s) => s.kind === kind && s.countryCode === cc)?._count._all ?? 0;
    return {
      config,
      counters: [...codes].sort().flatMap((countryCode) =>
        (['SUPPLIER', 'FACTORY'] as FoundingKind[]).map((kind) => ({ kind, countryCode, used: used(kind, countryCode), total: capFor(kind, config) })),
      ),
      candidates: pool.flatMap((c) => {
        const rows: Array<Record<string, unknown>> = [];
        const base = { traderId: c.id, companyName: c.companyName, countryCode: c.countryCode };
        if (c.isSupplier && !c.isFoundingTrader) rows.push({ ...base, kind: 'SUPPLIER' });
        if (c.isCabinManufacturer && !c.isFoundingFactory) rows.push({ ...base, kind: 'FACTORY' });
        return rows;
      }),
      partners: partners.flatMap((p) => {
        const rows: Array<Record<string, unknown>> = [];
        const base = { traderId: p.id, companyName: p.companyName, countryCode: p.countryCode };
        const auto = (k: FoundingKind) => p.foundingSlots.find((s) => s.kind === k)?.auto ?? false;
        if (p.isFoundingTrader) rows.push({ ...base, kind: 'SUPPLIER', since: p.foundingSince, until: planEnd.get(p.id) ?? null, auto: auto('SUPPLIER') });
        if (p.isFoundingFactory) rows.push({ ...base, kind: 'FACTORY', since: p.foundingFactorySince, until: p.foundingFactoryUntil, auto: auto('FACTORY') });
        return rows;
      }),
    };
  }
}
