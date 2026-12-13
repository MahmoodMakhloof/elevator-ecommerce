/**
 * «جاهزية الربح» (docs/MONEY.md §4): per profit switch, is it payable, is it
 * past the earliest date, do its gates pass — plus the guard every settings
 * write goes through so a switch can never be on with no way to pay, and can
 * be opened early or with failing gates only with a typed confirmation that is
 * audit-logged. Advisory, never a hard block on the owner (decision 1b).
 */
import { BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getSettingDefinition } from '../settings/settings-registry';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { DEFAULT_GATE_CONFIG, dateState, evaluateGates, evaluateSwitch } from './monetization-gates';
import { collectGateMetrics, readGateConfig } from './monetization-metrics';
import {
  GUARDED_KEYS,
  K,
  PROFIT_SWITCH_KEYS,
  SWITCH_PLAN,
  SwitchPlanEntry,
  confirmationPhrase,
  isSwitchOn,
  newlyClosed,
  newlyOpened,
  prerequisiteProblems,
} from './profit-switch-rules';

const logger = new Logger('ProfitSwitchGuard');

/** Stored value, else the registry default, for each key. */
export async function readEffectiveSettings(prisma: Pick<PrismaService, 'systemSetting'>, keys: readonly string[]): Promise<Record<string, string>> {
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: [...keys] } }, select: { key: true, value: true } });
  const stored = new Map(rows.map((r) => [r.key, r.value ?? '']));
  const out: Record<string, string> = {};
  for (const k of keys) out[k] = stored.get(k) ?? getSettingDefinition(k)?.defaultValue ?? '';
  return out;
}

/** What the guard and the panel read: the seven switches, what they need to be payable, and the date. */
export const READINESS_KEYS: readonly string[] = [...GUARDED_KEYS, K.earliestOpenDate];

/** The value that turns a plan entry on, to ask "would it be payable if opened?". */
function valueWhenOn(p: SwitchPlanEntry, effective: Record<string, string>): string {
  if (p.target) return p.target;
  if (p.key === K.tendersCreationFee || p.key === K.tendersEntryFee) return String(Math.max(Number(effective[p.key]) || 0, 1));
  return '1';
}

export function payableIfOpened(p: SwitchPlanEntry, effective: Record<string, string>): { payable: boolean; problems: string[] } {
  const hypothetical = { ...effective, [p.key]: valueWhenOn(p, effective) };
  const problems = prerequisiteProblems(hypothetical).filter((x) => x.switchKey === p.key).map((x) => x.message);
  return { payable: problems.length === 0, problems };
}

export async function computeReadiness(prisma: PrismaService, now = new Date()) {
  const [effective, metrics, config, bank] = await Promise.all([
    readEffectiveSettings(prisma, READINESS_KEYS),
    collectGateMetrics(prisma, now),
    readGateConfig(prisma),
    getPlatformBankDetails(prisma).catch(() => null),
  ]);
  const gates = evaluateGates(metrics, config);
  const date = dateState(effective[K.earliestOpenDate], now);
  const bankReady = !!bank && Object.values(bank).some((v) => !!v);
  const switches = SWITCH_PLAN.map((p) => {
    const pay = payableIfOpened(p, effective);
    const r = evaluateSwitch(p, gates, date, pay.payable);
    return {
      id: p.id,
      key: p.key,
      target: p.target ?? null,
      step: p.step,
      labelAr: p.labelAr,
      labelEn: p.labelEn,
      whoPaysAr: p.whoPaysAr,
      whoPaysEn: p.whoPaysEn,
      noteAr: p.noteAr,
      noteEn: p.noteEn,
      isOn: isSwitchOn(p.key, effective, p.target),
      gates: p.gates,
      payable: pay.payable,
      payableProblems: pay.problems,
      ...r,
      /** Typing this opens the switch even when it is not ready (audit-logged). */
      confirmationPhrase: confirmationPhrase(p),
    };
  });
  return {
    generatedAt: now.toISOString(),
    earliestOpenDate: date.date,
    dateSet: date.set,
    dateReached: date.reached,
    daysLeft: date.daysLeft,
    bankDetailsReady: bankReady,
    config,
    gates: Object.values(gates),
    gateMetrics: { opsOverdueKeys: metrics.opsOverdueKeys, activeTraders: metrics.activeTraders, tradersWithDeal: metrics.tradersWithDeal },
    switches,
    /** The advisory opening order, ascending by step; step 0 (not recommended) last. */
    recommendedOrder: [...switches].sort((a, b) => (a.step || 9) - (b.step || 9)).map((s) => s.id),
    defaults: DEFAULT_GATE_CONFIG,
  };
}

export interface GuardedWrite {
  key: string;
  value: unknown;
}

export interface SwitchOpening {
  id: string;
  key: string;
  to: string;
  override: boolean;
  unmetAr: string[];
}

export interface GuardResult {
  opened: SwitchOpening[];
  closed: Array<{ id: string; key: string }>;
}

/**
 * Called by every settings write path after validation and before the write.
 * 1. Refuses (400 PROFIT_SWITCH_NOT_PAYABLE) a resulting state where a switch
 *    is on but unpayable.
 * 2. For a switch that turns on: when it is ready, passes; otherwise needs its
 *    phrase in `confirmations` (409 MONETIZATION_CONFIRMATION_REQUIRED).
 * Writes that touch none of the guarded keys return immediately.
 */
export async function guardProfitSwitchWrites(
  prisma: PrismaService,
  writes: GuardedWrite[],
  opts: { confirmations?: string[]; now?: Date } = {},
): Promise<GuardResult> {
  const touched = new Set(writes.map((w) => w.key).filter((k) => GUARDED_KEYS.includes(k)));
  if (touched.size === 0) return { opened: [], closed: [] };

  const current = await readEffectiveSettings(prisma, READINESS_KEYS);
  const effective: Record<string, string> = { ...current };
  for (const w of writes) if (GUARDED_KEYS.includes(w.key)) effective[w.key] = String(w.value ?? '').trim() || (getSettingDefinition(w.key)?.defaultValue ?? '');

  const problems = prerequisiteProblems(effective, touched);
  if (problems.length > 0) {
    throw new BadRequestException({
      statusCode: 400,
      code: 'PROFIT_SWITCH_NOT_PAYABLE',
      message: problems.map((p) => p.message).join(' — '),
      problems,
    });
  }

  const opening = newlyOpened(current, effective);
  const closed = newlyClosed(current, effective).map((p) => ({ id: p.id, key: p.key }));
  if (opening.length === 0) return { opened: [], closed };

  const now = opts.now ?? new Date();
  const readiness = await computeReadiness(prisma, now);
  const confirmations = new Set((opts.confirmations ?? []).map((c) => String(c).trim()));
  const opened: SwitchOpening[] = [];
  const missing: Array<{ id: string; phrase: string; unmetAr: string[]; unmetEn: string[] }> = [];
  for (const p of opening) {
    const r = readiness.switches.find((s) => s.id === p.id)!;
    const need = !r.dateOk || r.gateStatus !== 'ALL_PASS';
    if (!need) {
      opened.push({ id: p.id, key: p.key, to: effective[p.key], override: false, unmetAr: [] });
    } else if (confirmations.has(confirmationPhrase(p))) {
      opened.push({ id: p.id, key: p.key, to: effective[p.key], override: true, unmetAr: r.unmetAr });
    } else {
      missing.push({ id: p.id, phrase: confirmationPhrase(p), unmetAr: r.unmetAr, unmetEn: r.unmetEn });
    }
  }
  if (missing.length > 0) {
    throw new ConflictException({
      statusCode: 409,
      code: 'MONETIZATION_CONFIRMATION_REQUIRED',
      message:
        `فتح ${missing.map((m) => m.id).join('، ')} قبل جاهزيته يحتاج تأكيدًا مكتوبًا من لوحة «جاهزية الربح» (الإعدادات ← الربح). ` +
        missing.map((m) => `${m.id}: ${m.unmetAr.join('؛ ')}`).join(' | '),
      missing,
    });
  }
  return { opened, closed };
}

/** Audit trail of switch changes (activity log). Best effort: it never fails a write that already committed. */
export async function logProfitSwitchChanges(prisma: PrismaService, result: GuardResult, adminId: string | undefined): Promise<void> {
  const rows = [
    ...result.opened.map((o) => ({ action: o.override ? 'profit_switch_opened_override' : 'profit_switch_opened', id: o.id, key: o.key, meta: { to: o.to, override: o.override, unmet: o.unmetAr } })),
    ...result.closed.map((c) => ({ action: 'profit_switch_closed', id: c.id, key: c.key, meta: {} as Record<string, unknown> })),
  ];
  for (const r of rows) {
    try {
      await prisma.activityLog.create({
        data: {
          userId: adminId ?? null,
          type: 'SYSTEM_EVENT',
          entityType: 'profit_switch',
          entityId: r.key,
          action: r.action,
          description: `${r.action}: ${r.id}`,
          metadata: { id: r.id, key: r.key, ...r.meta } as any,
        },
      });
    } catch (err) {
      logger.warn(`profit switch audit failed: ${(err as Error).message}`);
    }
  }
}

export { PROFIT_SWITCH_KEYS };
