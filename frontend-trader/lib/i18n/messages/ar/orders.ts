/**
 * Supplier orders — app/dashboard/orders (list + detail).
 * A supplier's share of a customer order is a «طلب» (never «طلب فرعي»).
 * No platform margin, commission or customer prices here (GLOSSARY.md).
 */
export const orders = {
  title: "طلبات العملاء",
  description: "الطلبات المعيّنة لك: جهّزها واشحنها، وسجّل التسليم عند استلام العميل.",
  order: "طلب",
  subOrder: "طلب",
  orderNumber: "رقم الطلب",
  orderDate: "تاريخ الطلب",
  customerName: "العميل",
  noOrders: "لا توجد طلبات",
  pendingOrders: "طلبات بانتظار الشحن",
  backToOrders: "رجوع لطلبات العملاء",

  tabs: {
    needsShipping: "جديدة تحتاج شحن",
    onTheWay: "في الطريق",
    delivered: "تم تسليمها",
    deliveryIssues: "مشكلات توصيل",
    cancelled: "ملغية",
    all: "الكل",
  },
  filterLabel: "فلترة الطلبات حسب الحالة",
  searchPlaceholder: "ابحث برقم الطلب أو اسم العميل",

  columns: {
    order: "الطلب",
    date: "التاريخ",
    customer: "العميل",
    items: "الأصناف",
    owed: "مستحقك",
    collect: "للتحصيل",
    status: "الحالة",
  },
  moreItems: "و{n} أصناف أخرى",
  oneMoreItem: "وصنف آخر",
  noItems: "لا توجد أصناف",
  lateShipping: "متأخر في الشحن",

  emptyTitle: "لا توجد طلبات بعد",
  emptyDescription: "سيظهر هنا أي طلب تعيّنه المنصة لك، وسيصلك إشعار.",
  emptyTabTitle: "لا توجد طلبات هنا",
  emptyTabDescription: "لا توجد طلبات بهذه الحالة الآن.",
  noMatchTitle: "لا توجد طلبات مطابقة",
  noMatchDescription: "جرّب رقم طلب أو اسمًا آخر، أو افتح تبويب «الكل».",
  loadError: "تعذّر تحميل الطلبات. حاول مجددًا.",
  orderLoadError: "تعذّر تحميل هذا الطلب. حاول مجددًا.",
  notFoundTitle: "هذا الطلب غير موجود",
  notFoundDescription: "ربما الرابط غير صحيح أو الطلب غير معيّن لك.",
  previousPage: "الصفحة السابقة",
  nextPage: "الصفحة التالية",

  // Primary actions
  shipAction: "جهّز واشحن",
  deliverAction: "تم التسليم للعميل",
  deliverHintPaid: "بعد التأكيد يُضاف مستحقك لرصيدك.",
  deliverHintCash: "بعد التأكيد يُسجَّل التسليم ويُحدَّث حسابك مع مونترا.",
  deliveryFailedAction: "تعذّر التوصيل",
  nextStep: "الخطوة التالية",

  // Ship dialog
  shipDialogTitle: "شحن الطلب",
  shipDialogDescription: "اختر حجم الشحنة. تُحتسب تكلفة الشحن حسب الحجم والمحافظة.",
  shipmentSize: "حجم الشحنة",
  shipmentSizeRequired: "اختر حجم الشحنة أولًا",
  shippingClasses: {
    SMALL: "صغيرة",
    MEDIUM: "متوسطة (تروسيكل)",
    LARGE: "كبيرة",
    VERY_LARGE: "كبيرة جدًا",
  },
  confirmShip: "أكّد الشحن",
  shipped: "تم تسجيل شحن الطلب",

  // Deliver confirm
  deliverConfirmTitle: "هل استلم العميل الطلب؟",
  deliverConfirmDescription: "أكّد فقط عندما تصل الأصناف للعميل فعلًا. بعد التأكيد لا يمكنك التراجع عن هذه الخطوة.",
  deliverConfirmCollect: "تذكّر تحصيل {amount} من العميل.",
  confirmDeliver: "نعم، تم التسليم",
  delivered: "تم تسجيل تسليم الطلب",

  // Delivery failed dialog
  failureDialogTitle: "تعذّر التوصيل",
  failureDialogDescription: "أخبرنا بما حدث، وسيتواصل فريق المنصة مع العميل ويحدد موعد توصيل جديدًا.",
  failureSecondAttempt: "سبق تأجيل هذا الطلب مرة. إذا تعذّر التوصيل مجددًا سيُلغى الطلب.",
  failureReason: "السبب",
  selectReason: "اختر السبب",
  failureReasons: {
    CLIENT_NOT_AVAILABLE: "العميل غير موجود أو لا يردّ",
    CLIENT_REFUSED: "رفض العميل الاستلام",
    PAYMENT_NOT_READY: "العميل غير جاهز بالمبلغ",
    SITE_NOT_READY: "الموقع غير جاهز للاستلام",
    OTHER: "سبب آخر",
  },
  failureNotes: "تفاصيل",
  failureNotesRequired: "اكتب التفاصيل — مطلوبة عندما يكون السبب «سبب آخر»",
  failureNotesPlaceholder: "مثلًا: وصلنا الساعة 3 وكانت البوابة مغلقة",
  reasonRequired: "اختر سببًا",
  confirmFailure: "أرسل البلاغ",
  failureReported: "وصل البلاغ إلى فريق المنصة",

  changedMeanwhile: "تغيّرت حالة الطلب قبل قليل، وقد حدّثنا الصفحة. راجعها وحاول مجددًا.",

  // Status guidance
  guidance: {
    ship: "جهّز الأصناف واشحنها للعميل، واختر حجم الشحنة عند تسجيل الشحن.",
    shipRescheduled: "حدد فريق المنصة موعد توصيل جديدًا. جهّز الطلب واشحنه مجددًا.",
    shipLate: "هذا الطلب بانتظار الشحن منذ أكثر من يوم. اشحنه في أسرع وقت.",
    deliver: "الطلب في الطريق. عند استلام العميل سجّل التسليم، وإذا تعذّر التوصيل أبلغنا.",
    waitingPlatform: "بانتظار تحديد فريق المنصة موعد توصيل جديدًا",
    waitingPlatformHint: "لا يُطلب منك شيء الآن. سيصلك إشعار فور تحديد الموعد.",
    delivered: "تم تسليم الطلب للعميل. سيُحتسب مستحقك في حسابك مع المنصة.",
    cancelled: "تم إلغاء هذا الطلب.",
    rejected: "تم رفض هذا الطلب.",
  },

  // Stepper
  progress: "مراحل الطلب",
  steps: {
    assigned: "تم تعيينه لك",
    shipped: "تم الشحن",
    delivered: "تم التسليم",
    deliveryFailed: "تعذّر التوصيل",
    cancelled: "أُلغي",
    rejected: "تم الرفض",
  },

  // Sections
  customerSection: "العميل والتوصيل",
  customerInfo: "بيانات العميل",
  phone: "الهاتف",
  callCustomer: "اتصل بالعميل",
  deliveryAddress: "عنوان التوصيل",
  recipient: "المستلم",
  recipientPhone: "هاتف المستلم",
  openInMaps: "افتح في الخرائط",
  customerNotes: "ملاحظات العميل",
  paymentMethod: "طريقة الدفع",
  paymentMethodBalanceDue: "تحويل بنكي — يوجد رصيد للتحصيل عند التسليم",
  shipmentSizeLabel: "حجم الشحنة",
  shippingFeeHint: "سعر الشحن محسوب من جدول أسعار المنصة حسب الحجم والمسافة، ويدفعه العميل للمندوب عند الاستلام، وهو حقك بالكامل.",
  collectBreakdown: "متبقي المنتجات + الشحن",
  changeShipmentSize: "تعديل حجم الشحنة",
  repickTitle: "تعديل حجم الشحنة",
  saveShipmentSize: "حفظ الحجم",
  repickDescription: "اختر الحجم الصحيح للشحنة، وسيتعدل سعر الشحن والفاتورة تلقائيًا.",
  shipmentSizeUpdated: "تم تعديل حجم الشحنة",

  itemsSection: "الأصناف",
  itemsCount: "{n} صنف",
  item: "الصنف",
  quantity: "الكمية",
  yourUnitPrice: "سعرك للوحدة",
  agreedPrice: "السعر المتفق عليه وقت الطلب",
  // Why this order came to you (supplier selection; never names other suppliers).
  assignmentReason: {
    PRICED: "أُسند إليك هذا الطلب.",
    FALLBACK: "أُسند إليك لأنك أنسب مورّد متاح لهذا الطلب.",
    MANUAL: "أسندت إدارة المنصة هذا الطلب إليك.",
  },
  lineTotal: "الإجمالي",

  moneySection: "المبالغ",
  owedToYou: "مستحقك",
  owedToYouHint: "بأسعارك، ويُحتسب لك في حسابك مع المنصة.",
  collectOnDelivery: "تحصّل من العميل عند التسليم",
  nothingToCollect: "العميل دفع قيمة الطلب للمنصة — لا تحصّل منه شيئًا عند التسليم",

  timelineSection: "سجل الطلب",
  timeline: {
    created: "تم إنشاء الطلب",
    assigned: "تم تعيينه لك",
    accepted: "تم القبول",
    shipped: "تم الشحن",
    delivered: "تم التسليم",
    deliveryFailed: "تعذّر التوصيل",
    rescheduled: "تم تحديد موعد توصيل جديد",
    cancelled: "أُلغي",
  },
  failureReasonLabel: "السبب: {reason}",
  cancellationReason: "سبب الإلغاء",

  documentsSection: "المستندات",
  documentsHint: "اطبع إذن التسليم وأرسله مع الشحنة.",
  printDeliveryNote: "طباعة إذن التسليم",
  printOrderDetails: "طباعة تفاصيل الطلب",
  printFailed: "تعذّر فتح الطباعة. حاول مجددًا.",
  documentLoadFailed: "تعذّر تجهيز هذا المستند. حاول مجددًا.",
};
