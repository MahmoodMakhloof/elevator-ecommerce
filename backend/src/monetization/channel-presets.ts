/**
 * «لوحة التحكم في القنوات»: one button per channel that flips that channel's
 * switches together (docs/plans/TECHNICIANS_INSTANT_PLAN.md §9 and §11).
 *
 *   OPEN   = the simple, direct, no-profit state (what ships by default)
 *   CLOSED = the managed state the channel moves to when the owner closes it
 *
 * Pure (no Nest/Prisma): the preset says which keys flip to which values, how
 * to read the current state and which preconditions block CLOSE. The endpoint
 * that applies it is in monetization.service.ts (one batch through the
 * settings guards, audit-logged). Reopen is never blocked.
 *
 * Only keys that exist in the registry belong here. The technicians channel has
 * switch 1 (`services.dispatchMode`), switch 2 (`services.jobCommissionEnabled`
 * with the percent the admin set beforehand) and switch 3 (`services.jobPayment`:
 * through Montra; EGP jobs only, other currencies stay direct).
 */
import { INSTANT_SETTING_KEYS } from '../service-jobs/instant/instant-policy';
import { hasSubscriptionPrice } from './profit-switch-rules';

export type ChannelState = 'OPEN' | 'CLOSED' | 'PARTIAL';

export interface ChannelSwitch {
  key: string;
  /** Value while the channel is OPEN (simple and direct). */
  open: string;
  /** Value while CLOSED: a literal, or read from a config key the admin set beforehand. */
  closed: string | { fromConfig: string };
}

/** What the server knows about the world, for the CLOSE preconditions. */
export interface ChannelFacts {
  /** Technicians able to take an instant job (verified, accepting, not muted). */
  instantSupply?: number;
  /** Montra's bank details (or any payment instructions) are set: customers have somewhere to pay. */
  paymentDetailsConfigured?: boolean;
  /** Enabled countries whose currency is not EGP: their instant jobs stay paid directly to the technician. */
  nonEgpCountries?: string[];
}

export interface ChannelProblem {
  code: string;
  severity: 'BLOCK' | 'WARN';
  messageAr: string;
  messageEn: string;
}

export interface ChannelPreset {
  channel: string;
  labelAr: string;
  labelEn: string;
  switches: ChannelSwitch[];
  /** Keys the admin sets before closing (shown next to the button). */
  configKeys: string[];
  closePreconditions: (effective: Record<string, string | undefined>, facts: ChannelFacts) => ChannelProblem[];
}

const TRUE = new Set(['1', 'true', 'on', 'yes']);
const FALSE = new Set(['', '0', 'false', 'off', 'no']);

/** A JSON object compared as data: key order and spacing do not matter, and a country set to OPEN equals a country not listed. */
function canonicalMap(v: string): string | null {
  if (!v.startsWith('{')) return null;
  try {
    const o = JSON.parse(v) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const entries = Object.entries(o)
      .filter(([, val]) => String(val).toUpperCase() !== 'OPEN')
      .map(([k, val]) => [k.toUpperCase(), String(val).toUpperCase()])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return JSON.stringify(entries);
  } catch {
    return null;
  }
}

/** "1"/"true"/"on" compare equal; everything else compares case-insensitively. */
export function sameValue(a: string | undefined, b: string | undefined): boolean {
  const x = String(a ?? '').trim().toLowerCase();
  const y = String(b ?? '').trim().toLowerCase();
  const cx = canonicalMap(String(a ?? '').trim());
  const cy = canonicalMap(String(b ?? '').trim());
  if (cx !== null && cy !== null) return cx === cy;
  if ((TRUE.has(x) || FALSE.has(x)) && (TRUE.has(y) || FALSE.has(y))) return TRUE.has(x) === TRUE.has(y);
  return x === y;
}

export function closedValue(sw: ChannelSwitch, effective: Record<string, string | undefined>): string {
  return typeof sw.closed === 'string' ? sw.closed : String(effective[sw.closed.fromConfig] ?? '').trim();
}

/** OPEN when every switch holds its open value, CLOSED when every one holds its closed value, otherwise PARTIAL. */
export function channelState(preset: ChannelPreset, effective: Record<string, string | undefined>): ChannelState {
  const open = preset.switches.every((s) => sameValue(effective[s.key], s.open));
  if (open) return 'OPEN';
  const closed = preset.switches.every((s) => sameValue(effective[s.key], closedValue(s, effective)));
  return closed ? 'CLOSED' : 'PARTIAL';
}

export function closeWrites(preset: ChannelPreset, effective: Record<string, string | undefined>): Array<{ key: string; value: string }> {
  return preset.switches.map((s) => ({ key: s.key, value: closedValue(s, effective) }));
}

export function openWrites(preset: ChannelPreset): Array<{ key: string; value: string }> {
  return preset.switches.map((s) => ({ key: s.key, value: s.open }));
}

export const TECHNICIANS_PRESET: ChannelPreset = {
  channel: 'technicians',
  labelAr: 'الفنيون (طلب فني)',
  labelEn: 'Technicians',
  switches: [
    { key: INSTANT_SETTING_KEYS.dispatchMode, open: 'OFFERS', closed: 'INSTANT' },
    // The percent itself is the config (frozen per job at creation), so CLOSE only turns the switch on.
    { key: INSTANT_SETTING_KEYS.jobCommissionEnabled, open: '0', closed: '1' },
    // Switch 3: the customer pays Montra, which pays the technician's wallet after the dispute window (EGP jobs only).
    { key: INSTANT_SETTING_KEYS.jobPayment, open: 'DIRECT_CASH', closed: 'THROUGH_MONTRA' },
  ],
  configKeys: [
    INSTANT_SETTING_KEYS.jobCommissionPercent,
    INSTANT_SETTING_KEYS.jobCommissionBase,
    INSTANT_SETTING_KEYS.disputeWindowHours,
    INSTANT_SETTING_KEYS.providerDuesLimit,
    INSTANT_SETTING_KEYS.acceptWindowSeconds,
    INSTANT_SETTING_KEYS.waveSize,
    INSTANT_SETTING_KEYS.maxWaves,
    INSTANT_SETTING_KEYS.fallbackToOffers,
    INSTANT_SETTING_KEYS.radiusKm,
  ],
  closePreconditions: (eff, facts) => {
    const out: ChannelProblem[] = [];
    if (!(Number(String(eff[INSTANT_SETTING_KEYS.jobCommissionPercent] ?? '').trim()) > 0)) {
      out.push({
        code: 'COMMISSION_PERCENT_ZERO',
        severity: 'BLOCK',
        messageAr: 'حدّد نسبة عمولة الطلبات الفورية (أكبر من صفر) في إعدادات الفنيين قبل الإغلاق.',
        messageEn: 'Set the instant-job commission percent (above zero) in the technician settings before closing.',
      });
    }
    if (facts.instantSupply !== undefined && facts.instantSupply <= 0) {
      out.push({
        code: 'NO_INSTANT_SUPPLY',
        severity: 'BLOCK',
        messageAr: 'لا يوجد فنيون موثّقون ومتاحون لاستقبال الطلبات الفورية.',
        messageEn: 'There are no verified, available technicians to take instant jobs.',
      });
    }
    // Through Montra the customer needs somewhere to send a bank transfer (the wallet alone does not cover everyone).
    if (facts.paymentDetailsConfigured === false) {
      out.push({
        code: 'PAYMENT_DETAILS_MISSING',
        severity: 'BLOCK',
        messageAr: 'بيانات الدفع (الحساب البنكي / إنستاباي) غير مضبوطة: العميل لن يجد أين يحوّل لمونترا.',
        messageEn: 'Payment details (bank account / InstaPay) are not set: customers would have nowhere to transfer to Montra.',
      });
    }
    if (facts.nonEgpCountries?.length) {
      out.push({
        code: 'NON_EGP_ONLY',
        severity: 'WARN',
        messageAr: `الدفع عبر مونترا بالجنيه المصري فقط: طلبات ${facts.nonEgpCountries.join('، ')} تبقى مدفوعة للفني مباشرة.`,
        messageEn: `Payment through Montra is EGP only: jobs in ${facts.nonEgpCountries.join(', ')} stay paid directly to the technician.`,
      });
    }
    return out;
  },
};

/** The country the market-mode preset flips (the only live market; a second country gets its own preset). */
export const OPEN_MARKET_PRESET_COUNTRY = 'EG';

/**
 * «السوق المفتوح ↔ المُدار»: CLOSE = managed mode (anonymous offers, chat, invoice and payment through Montra)
 * + the commission switch at the configured percent; REOPEN = the open market and no commission.
 * A request keeps the mode it was created in, so flipping never changes one in flight.
 */
export const OPEN_MARKET_PRESET: ChannelPreset = {
  channel: 'openMarket',
  labelAr: 'السوق (مفتوح / مُدار)',
  labelEn: 'Market (open / managed)',
  switches: [
    { key: 'market.mode', open: JSON.stringify({ [OPEN_MARKET_PRESET_COUNTRY]: 'OPEN' }), closed: JSON.stringify({ [OPEN_MARKET_PRESET_COUNTRY]: 'MANAGED' }) },
    { key: 'market.managed.payment.enabled', open: '1', closed: '1' },
    { key: 'market.managed.commissionPercent', open: '0', closed: { fromConfig: 'market.managed.closeCommissionPercent' } },
  ],
  configKeys: ['market.managed.closeCommissionPercent', 'market.managed.autoReceiptDays', 'market.managed.holdHours', 'market.chat.enabled'],
  closePreconditions: (eff, facts) => {
    const out: ChannelProblem[] = [];
    if (facts.paymentDetailsConfigured === false) {
      out.push({
        code: 'NO_PAYMENT_DETAILS',
        severity: 'BLOCK',
        messageAr: 'بيانات الدفع (الحساب البنكي / إنستاباي) غير مضبوطة: العميل لن يجد أين يحوّل.',
        messageEn: 'Payment details (bank account / InstaPay) are not set: customers would have nowhere to pay.',
      });
    }
    if (!(Number(String(eff['market.managed.closeCommissionPercent'] ?? '').trim()) > 0)) {
      out.push({
        code: 'NO_COMMISSION_PERCENT',
        severity: 'BLOCK',
        messageAr: 'حدّد نسبة العمولة (أكبر من صفر) في إعدادات السوق قبل الإغلاق.',
        messageEn: 'Set the commission percent (above zero) in the market settings before closing.',
      });
    }
    return out;
  },
};

const num = (v: string | undefined) => {
  const n = Number(String(v ?? '').trim());
  return Number.isFinite(n) ? n : 0;
};

/**
 * «مزاد المستعمل»: CLOSE = paid featuring of used listings (the seller buys the
 * badge). Needs a price and a duration; the guard refuses a switch on without them.
 */
export const USED_PRESET: ChannelPreset = {
  channel: 'used',
  labelAr: 'سوق المستعمل (تمييز الإعلانات)',
  labelEn: 'Used market (featured listings)',
  switches: [{ key: 'usedMarket.featuredEnabled', open: '0', closed: '1' }],
  configKeys: ['usedMarket.featuredPrice', 'usedMarket.featuredDays'],
  closePreconditions: (eff) => {
    const out: ChannelProblem[] = [];
    if (!(num(eff['usedMarket.featuredPrice']) > 0)) {
      out.push({
        code: 'FEATURED_PRICE_ZERO',
        severity: 'BLOCK',
        messageAr: 'حدّد سعر تمييز الإعلان (أكبر من صفر) قبل الإغلاق.',
        messageEn: 'Set the featured-listing price (above zero) before closing.',
      });
    }
    if (!(num(eff['usedMarket.featuredDays']) >= 1)) {
      out.push({
        code: 'FEATURED_DAYS_MISSING',
        severity: 'BLOCK',
        messageAr: 'حدّد مدة التمييز بالأيام (يوم على الأقل) قبل الإغلاق.',
        messageEn: 'Set the featuring duration in days (at least one) before closing.',
      });
    }
    return out;
  },
};

/**
 * «المناقصات»: CLOSE = the entry fee a company pays to see the full file and bid.
 * The creation fee is deliberately NOT in this preset (owner decision 3 in
 * SWITCH_PLAN: the demand side stays free). The fee itself is the config key
 * `tenders.closeEntryFee`, fixed per tender when it is published.
 */
export const TENDERS_PRESET: ChannelPreset = {
  channel: 'tenders',
  labelAr: 'المناقصات (رسوم دخول الشركات)',
  labelEn: 'Tenders (company entry fee)',
  switches: [{ key: 'tenders.entryFee', open: '0', closed: { fromConfig: 'tenders.closeEntryFee' } }],
  configKeys: ['tenders.closeEntryFee'],
  closePreconditions: (eff) =>
    num(eff['tenders.closeEntryFee']) > 0
      ? []
      : [
          {
            code: 'ENTRY_FEE_ZERO',
            severity: 'BLOCK',
            messageAr: 'حدّد رسوم دخول المناقصة (أكبر من صفر) في إعدادات المناقصات قبل الإغلاق.',
            messageEn: 'Set the tender entry fee (above zero) in the tender settings before closing.',
          },
        ],
};

/**
 * «عقود الصيانة»: its own channel (not folded into technicians) because it is
 * a different payer rhythm (a monthly commission invoice per contract, Montra
 * never holds the money) and it applies to contracts, not instant jobs.
 */
export const CONTRACTS_PRESET: ChannelPreset = {
  channel: 'contracts',
  labelAr: 'عقود الصيانة (عمولة شهرية)',
  labelEn: 'Maintenance contracts (monthly commission)',
  switches: [{ key: 'providers.contractBilling', open: '0', closed: '1' }],
  configKeys: ['providers.contractCommissionPercent'],
  closePreconditions: (eff) =>
    num(eff['providers.contractCommissionPercent']) > 0
      ? []
      : [
          {
            code: 'CONTRACT_COMMISSION_ZERO',
            severity: 'BLOCK',
            messageAr: 'حدّد نسبة عمولة عقود الصيانة (أكبر من صفر) قبل الإغلاق.',
            messageEn: 'Set the maintenance-contract commission percent (above zero) before closing.',
          },
        ],
};

/** «اشتراك مقدمي الخدمة»: free monthly quota then a subscription; needs a price for at least one country. */
export const PROVIDER_SUBSCRIPTION_PRESET: ChannelPreset = {
  channel: 'providerSubscription',
  labelAr: 'اشتراك مقدمي الخدمة',
  labelEn: 'Provider subscription',
  switches: [{ key: 'providers.phase', open: 'OPEN', closed: 'SUBSCRIPTION' }],
  configKeys: ['providers.subscriptionPrices', 'providers.freeJobsPerMonth'],
  closePreconditions: (eff) =>
    hasSubscriptionPrice(eff['providers.subscriptionPrices'])
      ? []
      : [
          {
            code: 'SUBSCRIPTION_PRICE_MISSING',
            severity: 'BLOCK',
            messageAr: 'حدّد سعر الاشتراك الشهري لدولة واحدة على الأقل قبل الإغلاق.',
            messageEn: 'Set the monthly subscription price for at least one country before closing.',
          },
        ],
};

/** One entry per channel that has real profit-switch keys. */
export const CHANNEL_PRESETS: readonly ChannelPreset[] = [
  TECHNICIANS_PRESET,
  OPEN_MARKET_PRESET,
  USED_PRESET,
  TENDERS_PRESET,
  CONTRACTS_PRESET,
  PROVIDER_SUBSCRIPTION_PRESET,
];

/**
 * Channels with no paid mode defined yet (no profit-switch key exists for them in
 * the registry). The panel lists them so the owner sees the gap; nothing here is
 * writable and no business rule is invented for them.
 */
export const CHANNELS_WITHOUT_PAID_MODE: ReadonlyArray<{ channel: string; labelAr: string; labelEn: string }> = [
  { channel: 'cabin', labelAr: 'الكابينة', labelEn: 'Cabin' },
  { channel: 'store', labelAr: 'المتجر', labelEn: 'Store' },
  { channel: 'marketSupply', labelAr: 'السوق: اشتراك وظهور مميز للتجار', labelEn: 'Market: trader subscription and featured placement' },
];

export function findPreset(channel: string): ChannelPreset | undefined {
  return CHANNEL_PRESETS.find((p) => p.channel === channel);
}
