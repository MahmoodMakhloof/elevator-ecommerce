/**
 * Copy of the assistant's cards and action results (Modern Standard Arabic
 * first, English). The chat clients render cards as given, so the labels are
 * localized here, once, from the locale the client sent.
 */

export type AgentLocale = 'ar' | 'en';

export const agentLocale = (raw: unknown): AgentLocale => (typeof raw === 'string' && raw.toLowerCase().startsWith('en') ? 'en' : 'ar');

const ORDER_STATUS = {
  ar: {
    PENDING: 'بانتظار الدفع',
    CONFIRMED: 'مؤكد',
    PROCESSING: 'قيد التجهيز',
    SHIPPED: 'تم الشحن',
    DELIVERED: 'تم التسليم',
    CANCELLED: 'ملغي',
    DELIVERY_FAILED: 'تعذّر التسليم',
  },
  en: {
    PENDING: 'Awaiting payment',
    CONFIRMED: 'Confirmed',
    PROCESSING: 'Being prepared',
    SHIPPED: 'Shipped',
    DELIVERED: 'Delivered',
    CANCELLED: 'Cancelled',
    DELIVERY_FAILED: 'Delivery failed',
  },
} as const;

const REQUEST_STATUS = {
  ar: { OPEN: 'مفتوح', CLOSED: 'مغلق', EXPIRED: 'منتهي', CANCELLED: 'ملغي' },
  en: { OPEN: 'Open', CLOSED: 'Closed', EXPIRED: 'Expired', CANCELLED: 'Cancelled' },
} as const;

const TICKET_STATUS = {
  ar: { OPEN: 'مفتوحة', PENDING: 'قيد المعالجة', RESOLVED: 'تم الحل', CLOSED: 'مغلقة' },
  en: { OPEN: 'Open', PENDING: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' },
} as const;

const TIER = {
  ar: { BRONZE: 'برونزي', SILVER: 'فضي', GOLD: 'ذهبي' },
  en: { BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold' },
} as const;

const pick = (table: Record<AgentLocale, Record<string, string>>, locale: AgentLocale, key: string | null | undefined): string =>
  (key && table[locale][key]) || key || '';

export const orderStatusLabel = (l: AgentLocale, s: string) => pick(ORDER_STATUS, l, s);
export const requestStatusLabel = (l: AgentLocale, s: string) => pick(REQUEST_STATUS, l, s);
export const ticketStatusLabel = (l: AgentLocale, s: string) => pick(TICKET_STATUS, l, s);
export const tierLabel = (l: AgentLocale, s: string | null | undefined) => pick(TIER, l, s);

const COPY = {
  ar: {
    order: (ref: string) => `طلب ${ref}`,
    items: (n: number) => (n === 1 ? 'قطعة واحدة' : n === 2 ? 'قطعتان' : n <= 10 ? `${n} قطع` : `${n} قطعة`),
    offers: (n: number) => (n === 0 ? 'لا عروض بعد' : n === 1 ? 'عرض واحد' : n === 2 ? 'عرضان' : n <= 10 ? `${n} عروض` : `${n} عرضًا`),
    bestPrice: 'أفضل سعر',
    cabinOrder: (ref: string) => `طلب كابينة ${ref}`,
    ticket: 'تذكرة دعم',
    wallet: 'رصيد المحفظة',
    inDebt: 'عليك مستحقات',
    rewards: 'مستوى المكافآت',
    discount: (p: number) => `خصم ${p}%`,
    toNext: (amount: string, tier: string) => `باقٍ ${amount} للوصول إلى المستوى ${tier}`,
    cart: 'سلتك',
    contact: (name: string) => `التواصل مع ${name}`,
    offPlatform: 'الاتفاق والدفع بينك وبين التاجر مباشرة.',
    cheapest: 'الأرخص',
    fastest: 'الأسرع',
    topRated: 'الأعلى تقييمًا',
    contacted: 'تواصلت معه',
    verified: 'موثّق',
    deliveryDays: (d: number) => (d === 0 ? 'متوفر فورًا' : d === 1 ? 'التوصيل خلال يوم' : `التوصيل خلال ${d} أيام`),
    warranty: (m: number) => (m === 0 ? 'بدون ضمان' : `ضمان ${m} شهر`),
    rating: (r: number, n: number) => `${r.toFixed(1)}★ (${n})`,
    inbox: 'طلبات واردة',
    newRequests: (n: number) => (n === 0 ? 'لا طلبات جديدة' : `${n} طلب جديد`),
    myOffer: 'عرضي',
    noOffer: 'لم ترسل عرضًا بعد',
    openScreen: 'افتح الصفحة',
    // Confirm cards
    confirm: 'تأكيد',
    cancel: 'إلغاء',
    confirmPlaceOrder: 'تأكيد الطلب',
    confirmCancelOrder: (ref: string) => `إلغاء الطلب ${ref}`,
    confirmCreateRequest: 'نشر طلب عرض سعر للتجار',
    confirmCloseRequest: (ref: string) => `إغلاق الطلب ${ref}`,
    confirmCancelRequest: (ref: string) => `إلغاء الطلب ${ref}`,
    confirmReveal: (name: string) => `إظهار رقم ${name}`,
    confirmRequestTechnician: 'نشر طلب فني',
    confirmCancelJob: (ref: string) => `إلغاء طلب الفني ${ref}`,
    confirmTicket: 'فتح تذكرة دعم',
    confirmSendOffer: (ref: string) => `إرسال عرضك على ${ref}`,
    payFull: 'الدفع: تحويل كامل المبلغ',
    payDeposit: 'الدفع: عربون الآن والباقي عند الاستلام',
    useWallet: 'يُخصم من رصيد المحفظة أولًا',
    shipTo: (a: string) => `التوصيل إلى: ${a}`,
    country: (c: string) => `الدولة: ${c}`,
    category: (c: string) => `القسم: ${c}`,
    photos: (n: number) => `${n} صور مرفقة`,
    urgent: 'عاجل',
    acceptUsed: 'يقبل المستعمل',
    revealNote: 'سيظهر للتاجر أنك اخترت عرضه، وسنسألك لاحقًا: هل اشتريت؟',
    cancelOrderNote: 'لا يمكن التراجع عن الإلغاء.',
    shippingLater: 'تُحسب تكلفة الشحن بعد تأكيد الطلب.',
    totalLabel: 'الإجمالي',
    // Results
    done: 'تم',
    orderPlaced: (ref: string) => `تم إنشاء الطلب ${ref}. أكمل الدفع من صفحة الطلب.`,
    orderCancelled: (ref: string) => `تم إلغاء الطلب ${ref}.`,
    requestPosted: (ref: string, n: number) => `تم نشر طلبك ${ref} وأُرسل إلى ${n} تاجر.`,
    requestClosed: (ref: string) => `تم إغلاق الطلب ${ref}.`,
    jobPosted: (ref: string) => `تم نشر طلب الفني ${ref}.`,
    jobCancelled: (ref: string) => `تم إلغاء طلب الفني ${ref}.`,
    ticketOpened: 'تم فتح تذكرة الدعم، وسيرد عليك فريقنا.',
    offerSent: (ref: string) => `تم إرسال عرضك على ${ref}.`,
    actionCancelled: 'تم الإلغاء، ولم يُنفّذ شيء.',
    actionExpired: 'انتهت مهلة هذا التأكيد. اطلب من المساعد تجهيزه من جديد.',
    actionDone: 'نُفّذ هذا الإجراء من قبل.',
    actionFailed: 'تعذّر التنفيذ الآن. حاول مرة أخرى بعد قليل.',
  },
  en: {
    order: (ref: string) => `Order ${ref}`,
    items: (n: number) => (n === 1 ? '1 item' : `${n} items`),
    offers: (n: number) => (n === 0 ? 'No offers yet' : n === 1 ? '1 offer' : `${n} offers`),
    bestPrice: 'Best price',
    cabinOrder: (ref: string) => `Cabin order ${ref}`,
    ticket: 'Support ticket',
    wallet: 'Wallet balance',
    inDebt: 'You have dues',
    rewards: 'Rewards level',
    discount: (p: number) => `${p}% off`,
    toNext: (amount: string, tier: string) => `${amount} more to reach ${tier}`,
    cart: 'Your cart',
    contact: (name: string) => `Contact ${name}`,
    offPlatform: 'The deal and payment are between you and the trader.',
    cheapest: 'Cheapest',
    fastest: 'Fastest',
    topRated: 'Top rated',
    contacted: 'Contacted',
    verified: 'Verified',
    deliveryDays: (d: number) => (d === 0 ? 'In stock now' : d === 1 ? 'Delivery in 1 day' : `Delivery in ${d} days`),
    warranty: (m: number) => (m === 0 ? 'No warranty' : `${m}-month warranty`),
    rating: (r: number, n: number) => `${r.toFixed(1)}★ (${n})`,
    inbox: 'Incoming requests',
    newRequests: (n: number) => (n === 0 ? 'No new requests' : `${n} new`),
    myOffer: 'My offer',
    noOffer: 'No offer sent yet',
    openScreen: 'Open',
    confirm: 'Confirm',
    cancel: 'Cancel',
    confirmPlaceOrder: 'Place this order',
    confirmCancelOrder: (ref: string) => `Cancel order ${ref}`,
    confirmCreateRequest: 'Post a price request to traders',
    confirmCloseRequest: (ref: string) => `Close request ${ref}`,
    confirmCancelRequest: (ref: string) => `Cancel request ${ref}`,
    confirmReveal: (name: string) => `Show ${name}'s number`,
    confirmRequestTechnician: 'Post a technician request',
    confirmCancelJob: (ref: string) => `Cancel technician request ${ref}`,
    confirmTicket: 'Open a support ticket',
    confirmSendOffer: (ref: string) => `Send your offer on ${ref}`,
    payFull: 'Payment: full bank transfer',
    payDeposit: 'Payment: deposit now, balance on delivery',
    useWallet: 'Wallet balance is used first',
    shipTo: (a: string) => `Deliver to: ${a}`,
    country: (c: string) => `Country: ${c}`,
    category: (c: string) => `Category: ${c}`,
    photos: (n: number) => `${n} photos attached`,
    urgent: 'Urgent',
    acceptUsed: 'Used parts accepted',
    revealNote: 'The trader will see you chose their offer; later we will ask: did you buy?',
    cancelOrderNote: 'Cancelling cannot be undone.',
    shippingLater: 'Shipping is priced after the order is confirmed.',
    totalLabel: 'Total',
    done: 'Done',
    orderPlaced: (ref: string) => `Order ${ref} was placed. Complete the payment from the order page.`,
    orderCancelled: (ref: string) => `Order ${ref} was cancelled.`,
    requestPosted: (ref: string, n: number) => `Your request ${ref} was posted and sent to ${n} traders.`,
    requestClosed: (ref: string) => `Request ${ref} was closed.`,
    jobPosted: (ref: string) => `Technician request ${ref} was posted.`,
    jobCancelled: (ref: string) => `Technician request ${ref} was cancelled.`,
    ticketOpened: 'Your support ticket is open; our team will reply.',
    offerSent: (ref: string) => `Your offer on ${ref} was sent.`,
    actionCancelled: 'Cancelled. Nothing was done.',
    actionExpired: 'This confirmation expired. Ask the assistant to prepare it again.',
    actionDone: 'This action was already done.',
    actionFailed: 'Could not do it right now. Please try again shortly.',
  },
};

export type AgentCopy = (typeof COPY)['ar'];
export const copyFor = (l: AgentLocale): AgentCopy => COPY[l] as AgentCopy;

/** Latin digits everywhere (docs/DESIGN_PREMIUM.md ق٦). */
export function money(amount: number, currency: string): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(n)} ${currency}`;
}
