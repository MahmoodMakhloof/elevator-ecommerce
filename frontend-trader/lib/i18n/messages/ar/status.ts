/**
 * Labels for every backend status enum the portal can show
 * (backend/prisma/schema.prisma). Keys are the raw enum values so pages never
 * hand-map them: use <StatusBadge kind="subOrder" status={s} /> or
 * getStatusLabel(t, kind, status) from components/portal/status-badge.
 */
export const status = {
  /** SubOrderStatus — a supplier's share of a customer order ("طلب"). */
  subOrder: {
    PENDING: "في الانتظار",
    CONFIRMED: "مؤكد",
    ASSIGNED: "مطلوب تجهيزه",
    ACCEPTED: "اتقبل",
    SHIPPED: "اتشحن",
    DELIVERED: "اتسلّم",
    DELIVERY_FAILED: "فشل التسليم",
    RE_SCHEDULED: "ميعاد تسليم جديد",
    CASH_RECEIVED: "اتحصّل المبلغ",
    REJECTED: "مرفوض",
    CANCELLED: "ملغي",
  },
  /** OrderStatus as used by CabinOrder. */
  cabinOrder: {
    PENDING: "في الانتظار",
    CONFIRMED: "مؤكد",
    PROCESSING: "جاري التصنيع",
    SHIPPED: "اتشحن",
    DELIVERED: "اتسلّم",
    CANCELLED: "ملغي",
    DELIVERY_FAILED: "فشل التسليم",
  },
  /** OrderStatus as used by ProjectOrder. */
  projectOrder: {
    PENDING: "في الانتظار",
    CONFIRMED: "مؤكد",
    PROCESSING: "جاري التجهيز",
    SHIPPED: "اتشحن",
    DELIVERED: "اتسلّم",
    CANCELLED: "ملغي",
    DELIVERY_FAILED: "فشل التسليم",
  },
  /** ProjectStatus — the customer's project (BOM) itself. */
  project: {
    DRAFT: "مسودة",
    PENDING_QUOTES: "مستني عروض أسعار",
    QUOTED: "وصلته عروض",
    ORDERED: "اتطلب",
    CANCELLED: "ملغي",
  },
  /** ReturnStatus */
  return: {
    REQUESTED: "طلب جديد",
    UNDER_REVIEW: "قيد المراجعة",
    APPROVED: "موافق عليه",
    REJECTED: "مرفوض",
    PROCESSING: "جاري الاستلام",
    COMPLETED: "مكتمل",
    CANCELLED: "ملغي",
  },
  /** ReturnType */
  returnType: {
    EXCHANGE: "استبدال",
    REFUND_ONLY: "إرجاع ورد المبلغ",
  },
  /** ListingStatus — the supplier's price + stock on a catalog item ("منتج"). */
  listing: {
    ACTIVE: "ظاهر للعملاء",
    INACTIVE: "موقوف",
    PENDING_REVIEW: "قيد المراجعة",
  },
  /** ItemRequestStatus */
  itemRequest: {
    PENDING: "قيد المراجعة",
    APPROVED: "اتوافق عليه",
    MERGED: "موجود بالفعل",
    REJECTED: "مرفوض",
    CANCELLED: "ملغي",
  },
  /** SupportStatus */
  support: {
    OPEN: "مفتوحة",
    PENDING: "جاري المتابعة",
    RESOLVED: "اتحلّت",
    CLOSED: "مقفولة",
  },
  /** CommissionStatus — one commission record. */
  commission: {
    ACCRUED: "مستحقة",
    INVOICED: "في فاتورة",
    PAID: "مدفوعة",
    WAIVED: "معفاة",
    REVERSED: "اتردت",
  },
  /** CommissionInvoiceStatus — the monthly invoice from the platform. */
  invoice: {
    DRAFT: "مسودة",
    ISSUED: "مستحقة",
    PAID: "مدفوعة",
    OVERDUE: "متأخرة",
    CANCELLED: "ملغاة",
  },
  /** PaymentStatus — the customer's payment on an order. */
  payment: {
    PENDING: "لسه متدفعش",
    PENDING_CONFIRMATION: "مستني التأكيد",
    PAID: "مدفوع",
    FAILED: "فشل الدفع",
    REFUNDED: "اترد",
  },
  /** DepositStatus — cabin order deposit held by the platform. */
  deposit: {
    NOT_REQUIRED: "مفيش عربون",
    PENDING: "مستني العربون",
    RECEIPT_SUBMITTED: "الإيصال بيتراجع",
    CONFIRMED: "العربون محجوز عند المنصة",
    SETTLED: "اتسوّى",
    REFUNDED: "اترد للعميل",
    FORFEITED: "اتحوّل للمصنع",
    WAIVED: "معفي",
  },
  /** CabinOfferStatus — a job offered to a cabin factory. */
  cabinOffer: {
    PENDING: "مستني ردك",
    ACCEPTED: "قبلته",
    REJECTED: "رفضته",
    TIMEOUT: "انتهت المهلة",
    SKIPPED: "اتعدّى",
  },
  /** PaymentMethod */
  paymentMethod: {
    CARD: "كارت",
    MOBILE_WALLET: "محفظة موبايل",
    CASH_ON_DELIVERY: "الدفع عند الاستلام",
    BANK_TRANSFER: "تحويل بنكي",
    MANUAL: "يدوي",
  },
  unknown: "غير معروف",
};
