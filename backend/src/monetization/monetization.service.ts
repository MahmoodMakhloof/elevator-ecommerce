import { ConflictException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { computeReadiness, guardProfitSwitchWrites, logProfitSwitchChanges, readEffectiveSettings } from './monetization-readiness';
import { CHANNEL_PRESETS, ChannelPreset, channelState, closeWrites, findPreset, openWrites } from './channel-presets';
import { guardOwnedSettingsWrite } from '../settings/settings-write-guard';
import { getSettingDefinition } from '../settings/settings-registry';
import { resetSettingsCaches } from '../settings/settings-cache-registry';
import { getPlatformBankDetails } from '../common/platform-settings.util';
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

  // ── «لوحة القنوات»: one button per channel (channel-presets.ts) ─────────────

  private presetKeys(p: ChannelPreset): string[] {
    return [...new Set([...p.switches.map((s) => s.key), ...p.configKeys, ...p.switches.flatMap((s) => (typeof s.closed === 'string' ? [] : [s.closed.fromConfig]))])];
  }

  private async channelFacts(channel: string, now: Date) {
    if (channel === 'technicians') {
      const instantSupply = await this.prisma.serviceProviderProfile.count({
        where: { hiddenAt: null, acceptingJobs: true, OR: [{ mutedAt: null }, { mutedUntil: { lte: now } }], user: { isActive: true, proVerifiedAt: { not: null } } },
      });
      const bank = await getPlatformBankDetails(this.prisma).catch(() => null);
      const foreign = await this.prisma.country.findMany({ where: { isEnabled: true, currency: { not: 'EGP' } }, select: { code: true } });
      return { instantSupply, paymentDetailsConfigured: !!bank && Object.values(bank).some((v) => !!v), nonEgpCountries: foreign.map((c) => c.code) };
    }
    if (channel === 'openMarket') {
      const bank = await getPlatformBankDetails(this.prisma).catch(() => null);
      return { paymentDetailsConfigured: !!bank && Object.values(bank).some((v) => !!v) };
    }
    return {};
  }

  /** GET /admin/monetization/channels: every channel with its state (OPEN | CLOSED | PARTIAL) and config. */
  async channels(now = new Date()) {
    const out = [];
    for (const p of CHANNEL_PRESETS) {
      const eff = await readEffectiveSettings(this.prisma, this.presetKeys(p));
      out.push({
        channel: p.channel,
        labelAr: p.labelAr,
        labelEn: p.labelEn,
        state: channelState(p, eff),
        switches: p.switches.map((s) => ({ key: s.key, value: eff[s.key] })),
        config: Object.fromEntries(p.configKeys.map((k) => [k, eff[k]])),
        closeProblems: p.closePreconditions(eff, await this.channelFacts(p.channel, now)),
      });
    }
    return { channels: out };
  }

  /**
   * POST /admin/monetization/channels/:channel/close|open. ONE batch through
   * the settings guards (validation, profit-switch prerequisites and date
   * confirmation), then the same audit rows as a manual flip plus an
   * activity-log `channel_closed` / `channel_reopened`. `dryRun` returns the
   * writes and the problems without changing anything. Reopen is never blocked.
   */
  async setChannel(channel: string, action: 'close' | 'open', opts: { dryRun?: boolean; confirmOpen?: string[] }, adminId: string, now = new Date()) {
    const preset = findPreset(channel);
    if (!preset) throw new NotFoundException(`Unknown channel ${channel}`);
    const eff = await readEffectiveSettings(this.prisma, this.presetKeys(preset));
    const writes = action === 'close' ? closeWrites(preset, eff) : openWrites(preset);
    const problems = action === 'close' ? preset.closePreconditions(eff, await this.channelFacts(channel, now)) : [];
    const blocking = problems.filter((p) => p.severity === 'BLOCK');
    const state = channelState(preset, eff);
    if (opts.dryRun) {
      let confirmation: unknown = null;
      try {
        await guardProfitSwitchWrites(this.prisma, writes, { confirmations: opts.confirmOpen, now });
      } catch (err) {
        if (!(err instanceof HttpException)) throw err;
        confirmation = err.getResponse();
      }
      return { channel, action, dryRun: true, state, writes, problems, ready: blocking.length === 0 && !confirmation, confirmation };
    }
    if (blocking.length) {
      throw new ConflictException({ statusCode: 409, code: 'CHANNEL_NOT_READY', message: blocking.map((p) => p.messageAr).join(' — '), problems });
    }
    await guardOwnedSettingsWrite(this.prisma, writes, undefined, `POST /admin/monetization/channels/${channel}/${action}`);
    const switchChanges = await guardProfitSwitchWrites(this.prisma, writes, { confirmations: opts.confirmOpen, now });
    for (const w of writes) {
      const def = getSettingDefinition(w.key);
      await this.prisma.systemSetting.upsert({
        where: { key: w.key },
        create: { key: w.key, value: w.value, category: w.key.startsWith('market.') ? 'market' : 'providers', label: def?.labelEn ?? w.key, updatedBy: adminId },
        update: { value: w.value, updatedBy: adminId },
      });
    }
    resetSettingsCaches();
    await logProfitSwitchChanges(this.prisma, switchChanges, adminId);
    await this.prisma.activityLog
      .create({
        data: {
          userId: adminId,
          type: 'SYSTEM_EVENT',
          entityType: 'channel',
          entityId: channel,
          action: action === 'close' ? 'channel_closed' : 'channel_reopened',
          description: `${action === 'close' ? 'channel_closed' : 'channel_reopened'}: ${channel}`,
          metadata: { channel, writes, warnings: problems.filter((p) => p.severity === 'WARN').map((p) => p.code) } as any,
        },
      })
      .catch(() => undefined);
    return { channel, action, dryRun: false, state: channelState(preset, await readEffectiveSettings(this.prisma, this.presetKeys(preset))), writes, problems };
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
