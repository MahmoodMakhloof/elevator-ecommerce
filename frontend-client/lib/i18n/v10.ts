/**
 * Copy for the v10 buyer follow-ups on the storefront (payment deadline,
 * cabin cancel / cash on delivery, deal answers, «بانتظار إجابتك», job close
 * and contract offers, wallet withdrawal, support references, declared role).
 * Modern Standard Arabic plus English; digits are always Latin
 * (ar-EG-u-nu-latn). Its own file so it never collides with the other catalogs.
 */
"use client";

import { useI18n } from "./context";
import { arCount } from "./v2-count";

const enCount = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const ar = {
  common: {
    close: "إغلاق",
    retry: "أعد المحاولة",
    optional: "اختياري",
    confirm: "تأكيد",
    cancel: "تراجع",
    sending: "جارٍ الإرسال…",
    failed: "تعذّر تنفيذ الطلب. حاول مرة أخرى.",
  },
  pay: {
    title: (when: string) => `ادفع قبل ${when}`,
    body: "يُلغى الطلب تلقائيًا إن لم يصل التحويل قبل هذا الموعد.",
    left: "متبقٍ",
    days: (n: number) => arCount(n, ["يوم", "يومان", "أيام", "يومًا", "يوم"]),
    overdue: "انتهت مهلة الدفع. إذا حوّلت المبلغ، ارفع الإيصال أو تواصل مع الدعم.",
  },
  cabin: {
    remainingTitle: "المبلغ المتبقي",
    remainingBody: "يُدفع نقدًا للمصنع عند التسليم",
    shippedTitle: "الكابينة في الطريق إليك",
    eta: "الوصول المتوقع",
    factoryNote: "ملاحظة المصنع",
    cancel: "إلغاء الطلب",
    cancelTitle: "إلغاء طلب الكابينة؟",
    cancelBody: "يمكنك الإلغاء ما دام لم يقبله مصنع بعد. ما دُفع من المحفظة يعود إليها فورًا، وما حُوّل بنكيًا يردّه فريق المالية.",
    reason: "سبب الإلغاء",
    reasonPlaceholder: "مثال: غيّرت المقاسات",
    confirm: "نعم، ألغِ الطلب",
    keep: "تراجع",
    cancelled: "أُلغي طلب الكابينة",
    cancelledNote: "أُلغي هذا الطلب.",
  },
  deal: {
    noRevealPrompt: "انتهى طلبك. أخبرنا: هل حصلت على القطعة؟",
    noRevealTitle: "هل حصلت على القطعة؟",
    elsewhere: "اشتريتها من مكان آخر",
    sellerName: "ممّن اشتريت؟",
    sellerPlaceholder: "اسم المحل أو الشخص",
  },
  answers: {
    title: "بانتظار إجابتك",
    entry: "بانتظار إجابتك",
    entrySub: (n: number) => (n === 1 ? "سؤال واحد ينتظر إجابتك" : `${arCount(n, ["سؤال", "سؤالان", "أسئلة", "سؤالًا", "سؤال"])} تنتظر إجابتك`),
    intro: "إجاباتك القصيرة تساعدنا على عرض أسعار حقيقية وتقييمات موثوقة.",
    empty: "لا أسئلة تنتظرك",
    emptyBody: "أجبت عن كل شيء. سنضيف هنا أي سؤال جديد عن صفقاتك وتقييماتك.",
    answer: "أجب",
    asked: (d: string) => `منذ ${d}`,
    types: {
      MARKET_DEAL: "هل اشتريت القطعة؟",
      JOB_DEAL: "مع من اتفقت على العمل؟",
      PROFILE_DEAL: "هل اتفقت مع مقدّم الخدمة؟",
      USED_DEAL: "هل اشتريت الإعلان؟",
      RATE_TRADER: "قيّم التاجر",
      RATE_PROVIDER: "قيّم مقدّم الخدمة",
      RATE_TENDER: "قيّم الفائز بالمناقصة",
    } as Record<string, string>,
    signIn: "سجّل الدخول لترى الأسئلة التي تنتظرك.",
  },
  job: {
    found: "وجدت فنيًا",
    closeTitle: "مع من اتفقت؟",
    closeBody: "إجابتك اختيارية وتساعد غيرك على اختيار الفني المناسب.",
    outside: "من خارج مونترا",
    noAnswer: "أفضّل ألا أجيب",
    price: "بكم اتفقت؟",
    closeConfirm: "إغلاق الطلب",
    closed: "أُغلق الطلب",
    cancel: "إلغاء الطلب",
    cancelTitle: "إلغاء الطلب؟",
    cancelBody: "سيتوقف وصول العروض على هذا الطلب.",
    cancelReason: "سبب الإلغاء",
    cancelPlaceholder: "مثال: أصلحت العطل بنفسي",
    cancelConfirm: "نعم، ألغِ الطلب",
    cancelled: "أُلغي الطلب",
    contractTitle: "عقد صيانة",
    monthly: "السعر الشهري",
    visits: "الزيارات شهريًا",
    months: "مدة العقد",
    visitsN: (n: number) => arCount(n, ["زيارة واحدة", "زيارتان", "زيارات", "زيارة", "زيارة"]),
    monthsN: (n: number) => arCount(n, ["شهر واحد", "شهران", "أشهر", "شهرًا", "شهر"]),
    accept: "اقبل العقد",
    acceptTitle: "قبول عقد الصيانة",
    acceptBody: "يبدأ العقد فور قبوله بالشروط أعلاه، ويُدفع لمقدّم الخدمة مباشرة. مونترا ليست طرفًا في الدفع.",
    address: "عنوان المبنى",
    addressPlaceholder: "المبنى، الشارع، الحي",
    addressShort: "أدخل عنوان المبنى (3 أحرف على الأقل).",
    elevators: "عدد المصاعد",
    startDate: "تاريخ البدء",
    startHint: "اتركه فارغًا ليبدأ اليوم.",
    acceptConfirm: "اقبل العقد",
    accepted: "قُبل العقد وبدأ",
    perMonth: "شهريًا",
  },
  wallet: {
    withdraw: "سحب الرصيد",
    withdrawTitle: "سحب رصيد المحفظة",
    withdrawBody: "نحوّل المبلغ إلى حسابك بعد مراجعة فريق المالية. يُحجز المبلغ من رصيدك حتى التحويل.",
    method: "طريقة التحويل",
    methods: { BANK_TRANSFER: "تحويل بنكي", INSTAPAY: "إنستاباي", MOBILE_WALLET: "محفظة إلكترونية" } as Record<string, string>,
    details: "بيانات الحساب",
    detailsHint: {
      BANK_TRANSFER: "اسم البنك، اسم صاحب الحساب، رقم الحساب أو IBAN",
      INSTAPAY: "عنوان إنستاباي أو رقم الهاتف المرتبط",
      MOBILE_WALLET: "رقم المحفظة واسم صاحبها",
    } as Record<string, string>,
    detailsShort: "أدخل بيانات الحساب (4 أحرف على الأقل).",
    amount: "المبلغ",
    amountHint: (all: string) => `اتركه فارغًا لسحب الرصيد كله (${all}).`,
    amountBad: "أدخل مبلغًا صحيحًا لا يزيد على رصيدك.",
    submit: "أرسل طلب السحب",
    sent: "وصل طلب السحب، وسنُبلغك عند التحويل.",
    pendingNote: "لديك طلب سحب قيد المراجعة. يمكنك طلب سحب جديد بعد معالجته.",
    noBalance: "لا يوجد رصيد متاح للسحب.",
    listTitle: "طلبات السحب",
    listEmpty: "لم تطلب سحب رصيد بعد.",
    listFailed: "تعذّر تحميل طلبات السحب.",
    status: { PENDING: "قيد المراجعة", PAID: "تم التحويل", REJECTED: "مرفوض" } as Record<string, string>,
    reference: (r: string) => `المرجع: ${r}`,
    rejected: (r: string) => `السبب: ${r}`,
  },
  support: {
    about: "بخصوص",
    refs: {
      ORDER: (x: string) => `الطلب ${x}`,
      PART_REQUEST: (x: string) => `طلب القطعة ${x}`,
      JOB: (x: string) => `طلب الفني ${x}`,
      TENDER: (x: string) => `المناقصة ${x}`,
      CABIN_ORDER: (x: string) => `طلب الكابينة ${x}`,
    } as Record<string, (x: string) => string>,
    help: "تحتاج مساعدة في هذا الطلب؟",
    contact: "تواصل مع الدعم",
  },
  role: {
    title: "من أنت؟",
    hint: "يساعدنا على عرض ما يناسبك. لا يغيّر صلاحياتك.",
    none: "لا أريد التحديد",
    TECHNICIAN: "فني",
    COMPANY: "شركة مصاعد",
    OWNER: "مالك عقار / مدير مبنى",
  } as Record<string, string>,
  go: {
    finding: "نفتح طلبك…",
    notFound: "لم نجد هذا الطلب",
    notFoundBody: "تأكد أنك سجّلت الدخول بالحساب نفسه الذي أنشأ الطلب.",
    myOrders: "طلباتي",
  },
};

type Dict = typeof ar;

const en: Dict = {
  common: {
    close: "Close",
    retry: "Try again",
    optional: "Optional",
    confirm: "Confirm",
    cancel: "Back",
    sending: "Sending…",
    failed: "Something went wrong. Please try again.",
  },
  pay: {
    title: (when) => `Pay before ${when}`,
    body: "The order is cancelled automatically if the transfer does not arrive by then.",
    left: "Left",
    days: (n) => enCount(n, "day", "days"),
    overdue: "The payment window has ended. If you transferred, upload the receipt or contact support.",
  },
  cabin: {
    remainingTitle: "Remaining amount",
    remainingBody: "Paid in cash to the factory on delivery",
    shippedTitle: "Your cabin is on its way",
    eta: "Expected arrival",
    factoryNote: "Factory note",
    cancel: "Cancel order",
    cancelTitle: "Cancel this cabin order?",
    cancelBody: "You can cancel until a factory accepts it. Wallet money returns at once; a bank transfer is refunded by our finance team.",
    reason: "Reason",
    reasonPlaceholder: "e.g. I changed the dimensions",
    confirm: "Yes, cancel it",
    keep: "Back",
    cancelled: "Cabin order cancelled",
    cancelledNote: "This order was cancelled.",
  },
  deal: {
    noRevealPrompt: "Your request has ended. Did you get the part?",
    noRevealTitle: "Did you get the part?",
    elsewhere: "I bought it elsewhere",
    sellerName: "Who did you buy from?",
    sellerPlaceholder: "Shop or person",
  },
  answers: {
    title: "Waiting for your answer",
    entry: "Waiting for your answer",
    entrySub: (n) => `${enCount(n, "question", "questions")} waiting for you`,
    intro: "Your short answers help us show real prices and trusted ratings.",
    empty: "Nothing waiting for you",
    emptyBody: "You answered everything. New questions about your deals and ratings will appear here.",
    answer: "Answer",
    asked: (d) => `${d}`,
    types: {
      MARKET_DEAL: "Did you buy the part?",
      JOB_DEAL: "Who did you hire?",
      PROFILE_DEAL: "Did you agree with the provider?",
      USED_DEAL: "Did you buy the listing?",
      RATE_TRADER: "Rate the trader",
      RATE_PROVIDER: "Rate the provider",
      RATE_TENDER: "Rate the tender winner",
    },
    signIn: "Sign in to see the questions waiting for you.",
  },
  job: {
    found: "I found a technician",
    closeTitle: "Who did you hire?",
    closeBody: "Optional — it helps others choose the right technician.",
    outside: "Someone outside Montra",
    noAnswer: "I'd rather not say",
    price: "Agreed price",
    closeConfirm: "Close request",
    closed: "Request closed",
    cancel: "Cancel request",
    cancelTitle: "Cancel this request?",
    cancelBody: "No more offers will arrive on it.",
    cancelReason: "Reason",
    cancelPlaceholder: "e.g. I fixed it myself",
    cancelConfirm: "Yes, cancel it",
    cancelled: "Request cancelled",
    contractTitle: "Maintenance contract",
    monthly: "Monthly price",
    visits: "Visits per month",
    months: "Length",
    visitsN: (n) => enCount(n, "visit", "visits"),
    monthsN: (n) => enCount(n, "month", "months"),
    accept: "Accept contract",
    acceptTitle: "Accept the maintenance contract",
    acceptBody: "The contract starts on these terms once accepted and is paid to the provider directly. Montra is not a party to the payment.",
    address: "Building address",
    addressPlaceholder: "Building, street, district",
    addressShort: "Enter the building address (at least 3 characters).",
    elevators: "Number of elevators",
    startDate: "Start date",
    startHint: "Leave empty to start today.",
    acceptConfirm: "Accept contract",
    accepted: "Contract accepted",
    perMonth: "per month",
  },
  wallet: {
    withdraw: "Withdraw balance",
    withdrawTitle: "Withdraw your wallet balance",
    withdrawBody: "We transfer it to your account after our finance team reviews it. The amount is held from your balance until then.",
    method: "Transfer method",
    methods: { BANK_TRANSFER: "Bank transfer", INSTAPAY: "InstaPay", MOBILE_WALLET: "Mobile wallet" },
    details: "Account details",
    detailsHint: {
      BANK_TRANSFER: "Bank, account holder, account number or IBAN",
      INSTAPAY: "InstaPay address or linked phone number",
      MOBILE_WALLET: "Wallet number and holder name",
    },
    detailsShort: "Enter the account details (at least 4 characters).",
    amount: "Amount",
    amountHint: (all) => `Leave empty to withdraw the whole balance (${all}).`,
    amountBad: "Enter a valid amount, no more than your balance.",
    submit: "Send withdrawal request",
    sent: "Request received. We will tell you once it is transferred.",
    pendingNote: "You have a withdrawal under review. You can ask again once it is processed.",
    noBalance: "No balance available to withdraw.",
    listTitle: "Withdrawal requests",
    listEmpty: "No withdrawal requests yet.",
    listFailed: "Could not load your withdrawal requests.",
    status: { PENDING: "Under review", PAID: "Transferred", REJECTED: "Rejected" },
    reference: (r) => `Reference: ${r}`,
    rejected: (r) => `Reason: ${r}`,
  },
  support: {
    about: "About",
    refs: {
      ORDER: (x) => `Order ${x}`,
      PART_REQUEST: (x) => `Part request ${x}`,
      JOB: (x) => `Technician request ${x}`,
      TENDER: (x) => `Tender ${x}`,
      CABIN_ORDER: (x) => `Cabin order ${x}`,
    },
    help: "Need help with this?",
    contact: "Contact support",
  },
  role: {
    title: "Who are you?",
    hint: "Helps us show what suits you. It does not change your permissions.",
    none: "Prefer not to say",
    TECHNICIAN: "Technician",
    COMPANY: "Elevator company",
    OWNER: "Property owner / building manager",
  },
  go: {
    finding: "Opening your order…",
    notFound: "We could not find this order",
    notFoundBody: "Make sure you are signed in with the account that placed it.",
    myOrders: "My orders",
  },
};

export const v10Copy = { ar, en };
export type V10Copy = Dict;

/** The v10 catalog in the visitor's language. */
export function useV10(): V10Copy & { ar: boolean; locale: "ar" | "en" } {
  const { locale } = useI18n();
  const dict = locale === "en" ? en : ar;
  return { ...dict, ar: locale !== "en", locale: locale === "en" ? "en" : "ar" };
}

/** Latin-digit date (and time) in the visitor's language. */
export function v10Date(iso: string | null | undefined, ar: boolean, withTime = false): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(ar ? "ar-EG-u-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }),
  });
}

/** Western digits from what was typed (Arabic-Indic digits, thousands separators). */
export function parseAmount(v: string): number {
  return Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,،\s]/g, ""));
}
