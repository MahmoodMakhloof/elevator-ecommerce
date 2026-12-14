import { ConflictException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { computeReadiness, guardProfitSwitchWrites, logProfitSwitchChanges, readEffectiveSettings } from './monetization-readiness';
import { CHANNELS_WITHOUT_PAID_MODE, CHANNEL_PRESETS, ChannelPreset, ChannelProblem, channelState, closeWrites, closedValue, findPreset, openWrites, sameValue } from './channel-presets';
import { guardOwnedSettingsWrite } from '../settings/settings-write-guard';
import { getSettingDefinition, settingDomain } from '../settings/settings-registry';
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

  /** Registry metadata the panel needs to render a field (label, type, bounds, options). */
  private fieldMeta(key: string) {
    const d = getSettingDefinition(key);
    return {
      key,
      labelAr: d?.label ?? key,
      labelEn: d?.labelEn ?? key,
      descriptionAr: d?.description ?? null,
      descriptionEn: d?.descriptionEn ?? null,
      type: d?.type ?? 'text',
      min: d?.min ?? null,
      max: d?.max ?? null,
      options: d?.options ?? null,
      defaultValue: d?.defaultValue ?? null,
      // A key edited on a specialised page cannot be written from the panel: link there instead.
      adminHref: d?.adminHref ?? null,
      profitSwitch: !!d?.profitSwitch,
    };
  }

  /**
   * The CLOSE preview of one channel: the writes, the preset's problems, and what the
   * profit-switch guard would say (typed confirmation needed, or a switch that would
   * be on but unpayable). Reads only; nothing is written.
   */
  private async closePreview(preset: ChannelPreset, eff: Record<string, string>, opts: { confirmOpen?: string[]; now: Date }) {
    const writes = closeWrites(preset, eff);
    const problems: ChannelProblem[] = preset.closePreconditions(eff, await this.channelFacts(preset.channel, opts.now));
    let confirmation: any = null;
    try {
      await guardProfitSwitchWrites(this.prisma, writes, { confirmations: opts.confirmOpen, now: opts.now });
    } catch (err) {
      if (!(err instanceof HttpException)) throw err;
      const body = err.getResponse() as any;
      if (body?.code === 'MONETIZATION_CONFIRMATION_REQUIRED') confirmation = body;
      else {
        // PROFIT_SWITCH_NOT_PAYABLE (or similar): a hard stop the preset did not foresee.
        problems.push({ code: String(body?.code ?? 'SWITCH_REFUSED'), severity: 'BLOCK', messageAr: String(body?.message ?? err.message), messageEn: String(body?.message ?? err.message) });
      }
    }
    const blocking = problems.filter((p) => p.severity === 'BLOCK');
    return { writes, problems, blocking, confirmation, ready: blocking.length === 0 && !confirmation };
  }

  /**
   * GET /admin/monetization/channels: every channel with its state, each switch
   * (current / open / closed value), its config fields with registry metadata, and
   * the CLOSE dry run (preconditions, warnings, whether typed phrases are required
   * and which). Channels with no paid mode yet are listed separately.
   */
  async channels(now = new Date()) {
    const out = [];
    for (const p of CHANNEL_PRESETS) {
      const eff = await readEffectiveSettings(this.prisma, this.presetKeys(p));
      const state = channelState(p, eff);
      const preview = state === 'CLOSED' ? null : await this.closePreview(p, eff, { now });
      const missing: Array<{ id: string; phrase: string; unmetAr: string[]; unmetEn: string[] }> = preview?.confirmation?.missing ?? [];
      out.push({
        channel: p.channel,
        labelAr: p.labelAr,
        labelEn: p.labelEn,
        state,
        switches: p.switches.map((s) => ({
          ...this.fieldMeta(s.key),
          current: eff[s.key],
          open: s.open,
          closed: closedValue(s, eff),
          closedFromConfig: typeof s.closed === 'string' ? null : s.closed.fromConfig,
          atOpen: sameValue(eff[s.key], s.open),
          atClosed: sameValue(eff[s.key], closedValue(s, eff)),
        })),
        config: p.configKeys.map((k) => ({ ...this.fieldMeta(k), value: eff[k] })),
        closeCheck: preview
          ? {
              ready: preview.ready,
              writes: preview.writes,
              problems: preview.problems,
              warnings: preview.problems.filter((x) => x.severity === 'WARN'),
              confirmationRequired: missing.length > 0,
              phrases: missing.map((m) => m.phrase),
              confirmation: missing.length ? { message: String(preview.confirmation?.message ?? ''), missing } : null,
            }
          : null,
      });
    }
    return { channels: out, withoutPaidMode: CHANNELS_WITHOUT_PAID_MODE };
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
      if (action === 'open') return { channel, action, dryRun: true, state, writes, problems, ready: true, confirmation: null };
      const pv = await this.closePreview(preset, eff, { confirmOpen: opts.confirmOpen, now });
      return { channel, action, dryRun: true, state, writes: pv.writes, problems: pv.problems, ready: pv.ready, confirmation: pv.confirmation };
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
        create: { key: w.key, value: w.value, category: def?.tab ?? (def ? settingDomain(def) : 'system'), label: def?.labelEn ?? w.key, updatedBy: adminId },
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
