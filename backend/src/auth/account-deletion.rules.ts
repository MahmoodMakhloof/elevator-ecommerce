/**
 * What stops a self-service account deletion, and what the user is warned about.
 * Pure: the service gathers the facts, this decides. Messages are ar/en
 * (Modern Standard Arabic), chosen by the user's locale.
 */

export interface DeletionFacts {
  /** Store orders neither delivered nor cancelled. */
  ordersInFlight: number;
  cabinOrdersInFlight: number;
  returnsOpen: number;
  serviceRequestsActive: number;
  /** Customer wallet balance (positive: Montra owes the user; negative: the user owes). */
  walletBalance: number;
  walletTopupsUnderReview: number;
  /** Wallet withdrawal requests finance has not paid or rejected yet. */
  walletWithdrawalsPending?: number;
  /** Open-market requests that will be cancelled. */
  openPartRequests: number;
  /** Orders / invoices kept anonymized for accounting. */
  financialRecords: number;
  /** Tenders this user owns that are OPEN, or CLOSED and not awarded yet (bidders are waiting for a decision). */
  tendersOpen?: number;
  /** ACTIVE maintenance contracts, as the customer or as the provider. */
  activeServiceContracts?: number;
  /** Open «اطلب فني» jobs: cancelled automatically. */
  openServiceJobs?: number;
  /** Service provider side: the profile is hidden and these are withdrawn. */
  provider?: null | {
    activeOffers: number;
    activeBids: number;
  };
  trader: null | {
    subOrdersInFlight: number;
    returnsOpen: number;
    cabinOrdersInFlight: number;
    /** Commission the trader still owes Montra. */
    commissionBalance: number;
    activeOffers: number;
  };
}

export interface DeletionIssue {
  code: string;
  severity: 'BLOCK' | 'WARN';
  count: number;
  message: string;
}

type Msg = (n: number) => [ar: string, en: string];

const RULES: Array<{ code: string; severity: 'BLOCK' | 'WARN'; count: (f: DeletionFacts) => number; msg: Msg }> = [
  {
    code: 'ORDERS_IN_FLIGHT',
    severity: 'BLOCK',
    count: (f) => f.ordersInFlight,
    msg: (n) => [
      `لديك ${n} طلب شراء لم يُسلَّم أو يُلغَ بعد. انتظر حتى يكتمل التسليم أو ألغِ الطلب، ثم احذف حسابك.`,
      `You have ${n} store order(s) not yet delivered or cancelled. Wait for delivery or cancel them, then delete your account.`,
    ],
  },
  {
    code: 'CABIN_ORDERS_IN_FLIGHT',
    severity: 'BLOCK',
    count: (f) => f.cabinOrdersInFlight,
    msg: (n) => [
      `لديك ${n} طلب كابينة قيد التنفيذ، وقد يكون عربونه محفوظاً لدى المنصة. أكمل الطلب أو ألغِه أولاً.`,
      `You have ${n} cabin order(s) in progress, and the platform may be holding the deposit. Complete or cancel them first.`,
    ],
  },
  {
    code: 'RETURNS_OPEN',
    severity: 'BLOCK',
    count: (f) => f.returnsOpen,
    msg: (n) => [`لديك ${n} طلب إرجاع مفتوح. انتظر حتى يُغلق.`, `You have ${n} open return request(s). Wait until they are closed.`],
  },
  {
    code: 'SERVICE_REQUESTS_ACTIVE',
    severity: 'BLOCK',
    count: (f) => f.serviceRequestsActive,
    msg: (n) => [
      `لديك ${n} طلب خدمة (تركيب أو صيانة) قيد التنفيذ أو مدفوع. أكمله أو ألغِه أولاً.`,
      `You have ${n} service request(s) (installation or maintenance) paid or in progress. Complete or cancel them first.`,
    ],
  },
  {
    code: 'WALLET_BALANCE',
    severity: 'BLOCK',
    count: (f) => (f.walletBalance > 0 ? 1 : 0),
    msg: () => [
      'في محفظتك رصيد لم يُسترد. اطلب سحبه إلى حسابك من صفحة المحفظة (سحب الرصيد) أو استخدمه أولاً، لأن حذف الحساب يُفقدك الوصول إليه.',
      'Your wallet still holds a balance. Withdraw it to your account from the wallet page (Withdraw balance) or use it first: deleting the account would lose access to it.',
    ],
  },
  {
    code: 'WALLET_DEBT',
    severity: 'BLOCK',
    count: (f) => (f.walletBalance < 0 ? 1 : 0),
    msg: () => [
      'على محفظتك مبلغ مستحق للمنصة. سدّده أولاً ثم احذف حسابك.',
      'Your wallet shows an amount owed to the platform. Settle it first, then delete your account.',
    ],
  },
  {
    code: 'WALLET_TOPUP_UNDER_REVIEW',
    severity: 'BLOCK',
    count: (f) => f.walletTopupsUnderReview,
    msg: (n) => [
      `لديك ${n} عملية شحن للمحفظة بانتظار المراجعة. انتظر حتى تُراجَع.`,
      `You have ${n} wallet top-up(s) awaiting review. Wait until they are reviewed.`,
    ],
  },
  {
    code: 'WALLET_WITHDRAWAL_PENDING',
    severity: 'BLOCK',
    count: (f) => f.walletWithdrawalsPending ?? 0,
    msg: () => [
      'لديك طلب سحب رصيد قيد المعالجة. انتظر حتى يُحوَّل المبلغ إلى حسابك، ثم احذف حسابك.',
      'You have a wallet withdrawal being processed. Wait until the amount reaches your account, then delete your account.',
    ],
  },
  {
    code: 'TRADER_ORDERS_IN_FLIGHT',
    severity: 'BLOCK',
    count: (f) => (f.trader ? f.trader.subOrdersInFlight + f.trader.cabinOrdersInFlight : 0),
    msg: (n) => [
      `لديك ${n} طلب مُسند إليك لم يكتمل. سلّمه أو اطلب من الإدارة إعادة إسناده قبل حذف الحساب.`,
      `You have ${n} assigned order(s) not yet completed. Deliver them or ask the team to reassign them before deleting the account.`,
    ],
  },
  {
    code: 'TRADER_RETURNS_OPEN',
    severity: 'BLOCK',
    count: (f) => f.trader?.returnsOpen ?? 0,
    msg: (n) => [`لديك ${n} طلب إرجاع مفتوح على منتجاتك.`, `You have ${n} open return request(s) on your products.`],
  },
  {
    code: 'TRADER_COMMISSION_DUE',
    severity: 'BLOCK',
    count: (f) => ((f.trader?.commissionBalance ?? 0) > 0 ? 1 : 0),
    msg: () => [
      'عليك عمولة مستحقة للمنصة. سدّدها من صفحة الرصيد أولاً.',
      'You have commission due to the platform. Settle it from the balance page first.',
    ],
  },
  {
    code: 'TENDERS_OPEN',
    severity: 'BLOCK',
    count: (f) => f.tendersOpen ?? 0,
    msg: (n) => [
      `لديك ${n} مناقصة مفتوحة أو مغلقة بانتظار قرارك. اختر الفائز أو ألغِ المناقصة أولاً.`,
      `You have ${n} tender(s) open or closed awaiting your decision. Award or cancel them first.`,
    ],
  },
  {
    code: 'SERVICE_CONTRACTS_ACTIVE',
    severity: 'BLOCK',
    count: (f) => f.activeServiceContracts ?? 0,
    msg: (n) => [
      `لديك ${n} عقد صيانة ساري. أنهِ العقد أو ألغِه بالاتفاق مع الطرف الآخر أولاً.`,
      `You have ${n} active maintenance contract(s). End or cancel them with the other party first.`,
    ],
  },
  {
    code: 'OPEN_SERVICE_JOBS',
    severity: 'WARN',
    count: (f) => f.openServiceJobs ?? 0,
    msg: (n) => [
      `سيُلغى ${n} طلب فني مفتوح، ولن تصلك عروض عليه.`,
      `${n} open technician request(s) will be cancelled and will receive no more offers.`,
    ],
  },
  {
    code: 'PROVIDER_PROFILE_HIDDEN',
    severity: 'WARN',
    count: (f) => (f.provider ? 1 + f.provider.activeOffers + f.provider.activeBids : 0),
    msg: (n) => [
      'سيُخفى ملفك كمقدّم خدمة من الدليل، وستُسحب عروضك على طلبات الفنيين والمناقصات المفتوحة.',
      'Your service provider profile will be hidden from the directory, and your offers on open jobs and tenders will be withdrawn.',
    ],
  },
  {
    code: 'OPEN_PART_REQUESTS',
    severity: 'WARN',
    count: (f) => f.openPartRequests,
    msg: (n) => [
      `سيُلغى ${n} طلب قطعة مفتوح، ولن تصلك عروض عليه.`,
      `${n} open part request(s) will be cancelled and will receive no more offers.`,
    ],
  },
  {
    code: 'ACTIVE_OFFERS',
    severity: 'WARN',
    count: (f) => f.trader?.activeOffers ?? 0,
    msg: (n) => [
      `ستُسحب ${n} من عروض الأسعار التي أرسلتها، ولن تصلك طلبات جديدة.`,
      `${n} of your price offers will be withdrawn, and you will receive no new requests.`,
    ],
  },
  {
    code: 'FINANCIAL_RECORDS_KEPT',
    severity: 'WARN',
    count: (f) => f.financialRecords,
    msg: () => [
      'نحتفظ بسجلات الطلبات والفواتير السابقة لأغراض محاسبية وقانونية، بعد إزالة اسمك ورقمك منها.',
      'Past orders and invoices are kept for accounting and legal reasons, with your name and number removed.',
    ],
  },
];

export function deletionIssues(facts: DeletionFacts, locale?: string | null): DeletionIssue[] {
  const en = (locale ?? 'ar').toLowerCase().startsWith('en');
  const out: DeletionIssue[] = [];
  for (const rule of RULES) {
    const count = rule.count(facts);
    if (count <= 0) continue;
    const [ar, eng] = rule.msg(count);
    out.push({ code: rule.code, severity: rule.severity, count, message: en ? eng : ar });
  }
  return out;
}

export const hasBlockers = (issues: DeletionIssue[]) => issues.some((i) => i.severity === 'BLOCK');
