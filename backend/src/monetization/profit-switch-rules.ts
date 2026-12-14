/**
 * Profit-switch rules that need no database (unit-tested in
 * profit-switch-rules.spec.ts):
 *
 *  1. PREREQUISITES: a switch can never be "on" while there is no way to pay.
 *     Turning a phase to QUOTA/SUBSCRIPTION or enabling a featured switch is
 *     refused while its price map / fee is empty or invalid; clearing the
 *     price of a switch that is on is refused too.
 *  2. THE PLAN: which gates each switch needs and the recommended opening
 *     order (docs/MONTRA_BUSINESS_MODEL.md §8 decisions 1–2): opt-in switches
 *     first, the throttling switch (quota) late, subscriber ranking last.
 *
 * Defaults stay off/empty: this file never invents a price.
 */
import { cleanPrices } from '../providers/provider-policy';
import { parseFeaturedPrices } from '../open-market/market-phase';

export const K = {
  marketPhase: 'market.phase',
  marketSubscriptionPrices: 'market.subscriptionPrices',
  marketFeaturedEnabled: 'market.featuredEnabled',
  marketFeaturedPrices: 'market.featuredPrices',
  providersPhase: 'providers.phase',
  providersSubscriptionPrices: 'providers.subscriptionPrices',
  providersContractBilling: 'providers.contractBilling',
  providersContractCommissionPercent: 'providers.contractCommissionPercent',
  usedFeaturedEnabled: 'usedMarket.featuredEnabled',
  usedFeaturedPrice: 'usedMarket.featuredPrice',
  usedFeaturedDays: 'usedMarket.featuredDays',
  tendersCreationFee: 'tenders.creationFee',
  tendersEntryFee: 'tenders.entryFee',
  managedCommissionPercent: 'market.managed.commissionPercent',
  managedPaymentEnabled: 'market.managed.payment.enabled',
  jobCommissionEnabled: 'services.jobCommissionEnabled',
  jobCommissionPercent: 'services.jobCommissionPercent',
  jobPayment: 'services.jobPayment',
  earliestOpenDate: 'monetization.earliestOpenDate',
} as const;

/** The registry entries with `profitSwitch: true`. */
export const PROFIT_SWITCH_KEYS = [
  K.marketPhase,
  K.marketFeaturedEnabled,
  K.providersPhase,
  K.providersContractBilling,
  K.usedFeaturedEnabled,
  K.tendersCreationFee,
  K.tendersEntryFee,
  K.managedCommissionPercent,
  K.jobCommissionEnabled,
  K.jobPayment,
] as const;

/** Settings a switch's payability depends on (a write to one of these is checked too). */
export const SWITCH_DEPENDENCY_KEYS = [
  K.marketSubscriptionPrices,
  K.marketFeaturedPrices,
  K.providersSubscriptionPrices,
  K.providersContractCommissionPercent,
  K.usedFeaturedPrice,
  K.usedFeaturedDays,
  K.managedPaymentEnabled,
  K.jobCommissionPercent,
] as const;

export const GUARDED_KEYS: readonly string[] = [...PROFIT_SWITCH_KEYS, ...SWITCH_DEPENDENCY_KEYS];

const truthy = (v: string | undefined) => ['1', 'true', 'on', 'yes'].includes(String(v ?? '').trim().toLowerCase());
const num = (v: string | undefined) => {
  const s = String(v ?? '').trim();
  if (s === '') return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

function parseJson(v: string | undefined): unknown {
  try {
    return JSON.parse(String(v ?? '').trim() || '{}');
  } catch {
    return null;
  }
}

/** A subscription price map is usable when at least one country has a positive price. */
export function hasSubscriptionPrice(raw: string | undefined): boolean {
  const j = parseJson(raw);
  if (!j || typeof j !== 'object' || Array.isArray(j)) return false;
  return Object.keys(cleanPrices(j as Record<string, unknown>)).length > 0;
}

export function hasFeaturedPrice(raw: string | undefined): boolean {
  return Object.keys(parseFeaturedPrices(raw ?? '')).length > 0;
}

/** Is this switch on, in this effective state? (`target` narrows a phase switch to one value.) */
export function isSwitchOn(key: string, effective: Record<string, string | undefined>, target?: string): boolean {
  const v = effective[key];
  switch (key) {
    case K.marketPhase: {
      const p = String(v ?? '').trim().toUpperCase();
      return target ? p === target : p === 'QUOTA' || p === 'SUBSCRIPTION';
    }
    case K.providersPhase: {
      const p = String(v ?? '').trim().toUpperCase();
      return target ? p === target : p === 'SUBSCRIPTION';
    }
    case K.tendersCreationFee:
    case K.tendersEntryFee:
    case K.managedCommissionPercent:
      return num(v) > 0;
    case K.jobPayment:
      // Montra holding the money is the profit-bearing state; DIRECT_CASH (and garbage) is off.
      return String(v ?? '').trim().toUpperCase() === 'THROUGH_MONTRA';
    default:
      return truthy(v);
  }
}

export interface PrerequisiteProblem {
  switchKey: string;
  message: string;
}

/**
 * Problems that make a switch that is ON unpayable in `effective`. `touched`
 * limits the check to switches the current write concerns (an unrelated edit
 * is never blocked by an old problem).
 */
export function prerequisiteProblems(effective: Record<string, string | undefined>, touched?: ReadonlySet<string>): PrerequisiteProblem[] {
  const out: PrerequisiteProblem[] = [];
  const concerns = (...keys: string[]) => !touched || keys.some((k) => touched.has(k));
  const add = (switchKey: string, message: string) => out.push({ switchKey, message });

  if (concerns(K.marketPhase, K.marketSubscriptionPrices) && isSwitchOn(K.marketPhase, effective) && !hasSubscriptionPrice(effective[K.marketSubscriptionPrices])) {
    add(K.marketPhase, 'لا يمكن تفعيل مرحلة «حصة/اشتراك» في السوق المفتوح قبل تحديد سعر الاشتراك الشهري لدولة واحدة على الأقل (market.subscriptionPrices).');
  }
  if (concerns(K.providersPhase, K.providersSubscriptionPrices) && isSwitchOn(K.providersPhase, effective) && !hasSubscriptionPrice(effective[K.providersSubscriptionPrices])) {
    add(K.providersPhase, 'لا يمكن تفعيل «اشتراك» مقدمي الخدمة قبل تحديد سعر الاشتراك الشهري لدولة واحدة على الأقل (providers.subscriptionPrices).');
  }
  if (concerns(K.marketFeaturedEnabled, K.marketFeaturedPrices) && isSwitchOn(K.marketFeaturedEnabled, effective) && !hasFeaturedPrice(effective[K.marketFeaturedPrices])) {
    add(K.marketFeaturedEnabled, 'لا يمكن تفعيل الظهور المميز للتجار قبل تحديد سعره الشهري (market.featuredPrices).');
  }
  if (concerns(K.usedFeaturedEnabled, K.usedFeaturedPrice, K.usedFeaturedDays) && isSwitchOn(K.usedFeaturedEnabled, effective)) {
    if (!(num(effective[K.usedFeaturedPrice]) > 0)) {
      add(K.usedFeaturedEnabled, 'لا يمكن تفعيل تمييز إعلانات المستعمل قبل تحديد سعر التمييز (usedMarket.featuredPrice).');
    } else if (!(num(effective[K.usedFeaturedDays]) >= 1)) {
      add(K.usedFeaturedEnabled, 'لا يمكن تفعيل تمييز إعلانات المستعمل بدون مدة تمييز بالأيام (usedMarket.featuredDays).');
    }
  }
  if (concerns(K.providersContractBilling, K.providersContractCommissionPercent) && isSwitchOn(K.providersContractBilling, effective) && !(num(effective[K.providersContractCommissionPercent]) > 0)) {
    add(K.providersContractBilling, 'لا يمكن تفعيل تحصيل عمولة عقود الصيانة والنسبة صفر (providers.contractCommissionPercent).');
  }
  // Managed-market commission: Montra can only take a cut of money that goes through Montra.
  if (concerns(K.managedCommissionPercent, K.managedPaymentEnabled) && isSwitchOn(K.managedCommissionPercent, effective) && !truthy(effective[K.managedPaymentEnabled])) {
    add(K.managedCommissionPercent, 'لا يمكن تفعيل عمولة السوق المُدار والدفع عبر مونترا في المحادثة مقفول (market.managed.payment.enabled).');
  }
  // Technician instant-job commission: a switch that bills 0 is not a switch.
  if (concerns(K.jobCommissionEnabled, K.jobCommissionPercent) && isSwitchOn(K.jobCommissionEnabled, effective) && !(num(effective[K.jobCommissionPercent]) > 0)) {
    add(K.jobCommissionEnabled, 'لا يمكن تفعيل عمولة الطلبات الفورية للفنيين والنسبة صفر (services.jobCommissionPercent).');
  }
  return out;
}

// ── the opening plan ────────────────────────────────────────────────────────

export type GateId = 'opsSla' | 'firstOffer' | 'responseRate' | 'dealCoverage';

export interface SwitchPlanEntry {
  /** Stable id of this entry (a phase switch has one entry per target value). */
  id: string;
  key: string;
  /** For a phase switch, the value that turns it on. */
  target?: string;
  /** 1 = first to open … 4 = last; 0 = not recommended (kept at 0). */
  step: 0 | 1 | 2 | 3 | 4;
  gates: GateId[];
  labelAr: string;
  labelEn: string;
  whoPaysAr: string;
  whoPaysEn: string;
  noteAr: string;
  noteEn: string;
}

/** Recommended order = ascending `step`; ties are opened together or in either order. */
export const SWITCH_PLAN: readonly SwitchPlanEntry[] = [
  {
    id: 'tenders.entryFee', key: K.tendersEntryFee, step: 1, gates: ['opsSla'],
    labelAr: 'رسوم دخول المناقصة', labelEn: 'Tender entry fee',
    whoPaysAr: 'الشركات والتجار (العرض)', whoPaysEn: 'Companies / traders (supply side)',
    noteAr: 'اختياري وقابل للتراجع ولا يخنق العرض: أول ما يُفتح. المسار المالي مكتمل ويشمل الاسترداد.',
    noteEn: 'Opt-in and reversible, throttles nothing: open first. The money path is complete, refunds included.',
  },
  {
    id: 'market.featuredEnabled', key: K.marketFeaturedEnabled, step: 1, gates: ['opsSla', 'firstOffer'],
    labelAr: 'الظهور المميز للتجار', labelEn: 'Featured traders',
    whoPaysAr: 'التجار (العرض)', whoPaysEn: 'Traders (supply side)',
    noteAr: 'اختياري ولا يخنق أي تاجر: يُفتح مع رسوم دخول المناقصة. يحتاج سعرًا وسعة لكل قسم.',
    noteEn: 'Opt-in, throttles no trader: open together with the tender entry fee. Needs a price and a per-category capacity.',
  },
  {
    id: 'providers.phase', key: K.providersPhase, target: 'SUBSCRIPTION', step: 2, gates: ['opsSla', 'firstOffer', 'responseRate'],
    labelAr: 'اشتراك مقدمي الخدمة', labelEn: 'Provider subscription',
    whoPaysAr: 'الفنيون والشركات', whoPaysEn: 'Technicians / companies',
    noteAr: 'بعد حصة شهرية مجانية. مؤشرات السوق المفتوح هنا مؤشر بديل لأن الخدمات لا تملك مؤشرات خاصة بعد.',
    noteEn: 'After a free monthly quota. The open-market gates are a proxy: services has no gates of its own yet.',
  },
  {
    id: 'providers.contractBilling', key: K.providersContractBilling, step: 2, gates: ['opsSla', 'firstOffer', 'responseRate'],
    labelAr: 'عمولة عقود الصيانة', labelEn: 'Maintenance-contract commission',
    whoPaysAr: 'مقدم الخدمة (عمولة شهرية على كل عقد)', whoPaysEn: 'Provider (monthly commission per contract)',
    noteAr: 'مونترا لا تحتجز أموال العقد: تُصدر فاتورة عمولة شهرية للمزوّد فقط. تسري على العقود الجديدة.',
    noteEn: 'Montra never holds contract money: it bills the provider a monthly commission invoice. Applies to new contracts only.',
  },
  {
    id: 'usedMarket.featuredEnabled', key: K.usedFeaturedEnabled, step: 2, gates: ['opsSla'],
    labelAr: 'تمييز إعلانات المستعمل', labelEn: 'Featured used listings',
    whoPaysAr: 'البائعون (أي مستخدم)', whoPaysEn: 'Sellers (any user)',
    noteAr: 'اختياري وإيراده منخفض الأولوية. يحتاج سعرًا ومدة.', noteEn: 'Opt-in, low-priority revenue. Needs a price and a duration.',
  },
  {
    id: 'market.phase:QUOTA', key: K.marketPhase, target: 'QUOTA', step: 3, gates: ['opsSla', 'firstOffer', 'responseRate', 'dealCoverage'],
    labelAr: 'حصة شهرية في السوق المفتوح', labelEn: 'Open market monthly quota',
    whoPaysAr: 'التجار (العرض)', whoPaysEn: 'Traders (supply side)',
    noteAr: 'يخنق العرض (وهو الجانب النادر): لا يُفتح قبل كثافة العرض وإثبات القيمة للتاجر. حصة مجانية سخية أولًا.',
    noteEn: 'Throttles supply (the scarce side): not before supply density and proven trader value. Start with a generous free allowance.',
  },
  {
    id: 'market.phase:SUBSCRIPTION', key: K.marketPhase, target: 'SUBSCRIPTION', step: 4, gates: ['opsSla', 'firstOffer', 'responseRate', 'dealCoverage'],
    labelAr: 'اشتراك السوق المفتوح (ترتيب المشتركين أولًا)', labelEn: 'Open market subscription (subscribers ranked first)',
    whoPaysAr: 'التجار (العرض)', whoPaysEn: 'Traders (supply side)',
    noteAr: 'آخر ما يُفتح: ترتيب مدفوع يضعف ثقة العميل.', noteEn: 'Last: paid ranking dilutes customer trust.',
  },
  {
    id: 'market.managed.commissionPercent', key: K.managedCommissionPercent, step: 3, gates: ['opsSla'],
    labelAr: 'عمولة السوق المُدار', labelEn: 'Managed-market commission',
    whoPaysAr: 'العميل (تُضاف مرة واحدة على سعر البضاعة)', whoPaysEn: 'Customer (added once on the goods price)',
    noteAr: 'تُحسب من فاتورة المحادثة عند التحويل لمونترا. تسري على الفواتير الجديدة فقط ولا تُغيّر فاتورة صادرة. تحتاج أن يكون الدفع عبر مونترا مفعّلًا.',
    noteEn: 'Taken from the chat invoice when paid through Montra. New invoices only; an issued invoice never changes. Needs payment through Montra to be on.',
  },
  {
    id: 'services.jobCommissionEnabled', key: K.jobCommissionEnabled, step: 2, gates: ['opsSla', 'firstOffer', 'responseRate'],
    labelAr: 'عمولة الطلبات الفورية للفنيين', labelEn: 'Instant technician jobs commission',
    whoPaysAr: 'الفني (فاتورة عمولة بعد التسوية)', whoPaysEn: 'Technician (commission invoice after settlement)',
    noteAr: 'بعد تشغيل الطلب الفوري مجانًا. مونترا لا تحتجز أموال الطلب: الدفع نقدًا للفني وتُفوتَر عليه نسبة من الأجرة والمعاينة بعد مهلة الاعتراض. تسري على الطلبات الجديدة فقط.',
    noteEn: 'After instant dispatch has run free. Montra never holds the job money: cash goes to the technician and he is billed a percent of labour and visit after the dispute window. New jobs only.',
  },
  {
    id: 'services.jobPayment', key: K.jobPayment, target: 'THROUGH_MONTRA', step: 3, gates: ['opsSla', 'firstOffer', 'responseRate'],
    labelAr: 'الدفع عبر مونترا للطلبات الفورية', labelEn: 'Instant technician jobs paid through Montra',
    whoPaysAr: 'العميل يدفع لمونترا وتُخصم العمولة من حصة الفني عند التحويل لمحفظته', whoPaysEn: 'Customer pays Montra; the commission is taken from the technician\'s share when it is credited to his wallet',
    noteAr: 'آخر مفتاح يُفتح واختياري: مونترا تحتجز أموال العميل (التزام استرداد وترخيص) وتدفع للفني بعد مهلة الاعتراض. للطلبات الجديدة بالجنيه المصري فقط. يحتاج بيانات دفع مضبوطة.',
    noteEn: 'The last switch and optional: Montra holds the customer\'s money (refund and licensing exposure) and pays the technician after the dispute window. New EGP jobs only. Needs payment details to be set.',
  },
  {
    id: 'tenders.creationFee', key: K.tendersCreationFee, step: 0, gates: ['opsSla'],
    labelAr: 'رسوم إنشاء المناقصة', labelEn: 'Tender creation fee',
    whoPaysAr: 'العميل (الطلب)', whoPaysEn: 'Customer (demand side)',
    noteAr: 'غير موصى به: تُحمّل الجانب الذي يجب أن يبقى شبه مجاني (قرار المالك رقم 3: تبقى 0).',
    noteEn: 'Not recommended: it charges the side that should stay near-free (owner decision #3: keep 0).',
  },
];

export function planEntry(id: string): SwitchPlanEntry | undefined {
  return SWITCH_PLAN.find((p) => p.id === id);
}

export interface OpenedSwitch {
  id: string;
  key: string;
  target?: string;
  from: string;
  to: string;
}

/** Plan entries that are off in `prev` and on in `next`. */
export function newlyOpened(prev: Record<string, string | undefined>, next: Record<string, string | undefined>): SwitchPlanEntry[] {
  return SWITCH_PLAN.filter((p) => !isSwitchOn(p.key, prev, p.target) && isSwitchOn(p.key, next, p.target));
}

/** Plan entries that are on in `prev` and off in `next`. */
export function newlyClosed(prev: Record<string, string | undefined>, next: Record<string, string | undefined>): SwitchPlanEntry[] {
  return SWITCH_PLAN.filter((p) => isSwitchOn(p.key, prev, p.target) && !isSwitchOn(p.key, next, p.target));
}

/** The phrase an admin must type to open a switch before its date or with failing gates. */
export const confirmationPhrase = (p: Pick<SwitchPlanEntry, 'id'>) => p.id;
