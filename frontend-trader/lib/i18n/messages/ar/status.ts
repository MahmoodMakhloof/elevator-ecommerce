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
    ACCEPTED: "تم القبول",
    SHIPPED: "تم الشحن",
    DELIVERED: "تم التسليم",
    DELIVERY_FAILED: "فشل التسليم",
    RE_SCHEDULED: "موعد تسليم جديد",
    CASH_RECEIVED: "تم تحصيل المبلغ",
    REJECTED: "مرفوض",
    CANCELLED: "ملغي",
  },
  /** OrderStatus as used by CabinOrder. */
  cabinOrder: {
    PENDING: "في الانتظار",
    CONFIRMED: "مؤكد",
    PROCESSING: "جاري التصنيع",
    SHIPPED: "تم الشحن",
    DELIVERED: "تم التسليم",
    CANCELLED: "ملغي",
    DELIVERY_FAILED: "فشل التسليم",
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
    APPROVED: "تمت الموافقة عليه",
    MERGED: "موجود بالفعل",
    REJECTED: "مرفوض",
    CANCELLED: "ملغي",
  },
  /** SupportStatus */
  support: {
    OPEN: "مفتوحة",
    PENDING: "جاري المتابعة",
    RESOLVED: "تم الحل",
    CLOSED: "مغلقة",
  },
  /** CommissionStatus — one commission record. */
  commission: {
    ACCRUED: "مستحقة",
    INVOICED: "في فاتورة",
    PAID: "مدفوعة",
    WAIVED: "معفاة",
    REVERSED: "أُعيدت",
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
    PENDING: "لم يُدفع بعد",
    PENDING_CONFIRMATION: "بانتظار التأكيد",
    PAID: "مدفوع",
    FAILED: "فشل الدفع",
    REFUNDED: "تم الاسترداد",
  },
  /** DepositStatus — cabin order deposit held by the platform. */
  deposit: {
    NOT_REQUIRED: "لا يوجد عربون",
    PENDING: "بانتظار العربون",
    RECEIPT_SUBMITTED: "الإيصال قيد المراجعة",
    CONFIRMED: "العربون محجوز عند المنصة",
    SETTLED: "تمت التسوية",
    REFUNDED: "أُعيد للعميل",
    FORFEITED: "حُوّل للمصنع",
    WAIVED: "معفي",
  },
  /** CabinOfferStatus — a job offered to a cabin factory. */
  cabinOffer: {
    PENDING: "بانتظار ردك",
    ACCEPTED: "قبلتَه",
    REJECTED: "رفضتَه",
    TIMEOUT: "انتهت المهلة",
    SKIPPED: "تم تجاوزه",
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
