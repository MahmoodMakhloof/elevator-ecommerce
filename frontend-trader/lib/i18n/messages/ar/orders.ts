/**
 * Supplier orders — app/dashboard/orders (list + detail).
 * A supplier's share of a customer order is a «طلب» (never «طلب فرعي»).
 * No platform margin, commission or customer prices here (GLOSSARY.md).
 */
export const orders = {
  title: "طلباتي",
  description: "الطلبات اللي اتعينت لك: جهّزها واشحنها، وسجّل لما تتسلّم للعميل.",
  order: "طلب",
  subOrder: "طلب",
  orderNumber: "رقم الطلب",
  orderDate: "تاريخ الطلب",
  customerName: "العميل",
  noOrders: "مفيش طلبات",
  pendingOrders: "طلبات مستنية تتشحن",
  backToOrders: "رجوع لطلباتي",

  tabs: {
    needsShipping: "جديدة تحتاج شحن",
    onTheWay: "في الطريق",
    delivered: "اتسلمت",
    deliveryIssues: "مشاكل توصيل",
    cancelled: "ملغية",
    all: "الكل",
  },
  filterLabel: "فلترة الطلبات حسب الحالة",
  searchPlaceholder: "دوّر برقم الطلب أو اسم العميل",

  columns: {
    order: "الطلب",
    date: "التاريخ",
    customer: "العميل",
    items: "الأصناف",
    owed: "مستحقك",
    collect: "تحصّل",
    status: "الحالة",
  },
  moreItems: "و{n} أصناف تانية",
  oneMoreItem: "وصنف تاني",
  noItems: "مفيش أصناف",
  lateShipping: "متأخر في الشحن",

  emptyTitle: "مفيش طلبات لسه",
  emptyDescription: "أول ما المنصة تعيّن لك طلب هيظهر هنا، وهيوصلك إشعار.",
  emptyTabTitle: "مفيش طلبات هنا",
  emptyTabDescription: "مفيش طلبات بالحالة دي دلوقتي.",
  noMatchTitle: "مفيش طلبات مطابقة",
  noMatchDescription: "جرّب رقم طلب أو اسم تاني، أو شوف تبويب «الكل».",
  loadError: "معرفناش نحمّل الطلبات. حاول تاني.",
  orderLoadError: "معرفناش نحمّل الطلب ده. حاول تاني.",
  notFoundTitle: "الطلب ده مش موجود",
  notFoundDescription: "يمكن اللينك غلط أو الطلب مش متعيّن لك.",
  previousPage: "الصفحة اللي فاتت",
  nextPage: "الصفحة الجاية",

  // Primary actions
  shipAction: "جهّز واشحن",
  deliverAction: "اتسلّم للعميل",
  deliveryFailedAction: "التوصيل ما تمّش",
  nextStep: "الخطوة الجاية",

  // Ship dialog
  shipDialogTitle: "اشحن الطلب",
  shipDialogDescription: "اختار حجم الشحنة. تكلفة الشحن بتتحسب حسب الحجم والمحافظة.",
  shipmentSize: "حجم الشحنة",
  shipmentSizeRequired: "اختار حجم الشحنة الأول",
  shippingClasses: {
    SMALL: "صغيرة",
    MEDIUM: "متوسطة (تروسيكل)",
    LARGE: "كبيرة",
    VERY_LARGE: "كبيرة جدًا",
  },
  confirmShip: "أكّد الشحن",
  shipped: "الطلب اتسجل إنه اتشحن",

  // Deliver confirm
  deliverConfirmTitle: "العميل استلم الطلب؟",
  deliverConfirmDescription: "أكّد بس لما الأصناف توصل للعميل فعلًا. بعد التأكيد مش هتقدر ترجع الخطوة دي.",
  deliverConfirmCollect: "افتكر تحصّل {amount} من العميل.",
  confirmDeliver: "أيوه، اتسلّم",
  delivered: "الطلب اتسجل إنه اتسلّم",

  // Delivery failed dialog
  failureDialogTitle: "التوصيل ما تمّش",
  failureDialogDescription: "قولنا إيه اللي حصل، وفريق المنصة هيتواصل مع العميل ويحدد ميعاد توصيل جديد.",
  failureSecondAttempt: "الطلب ده اتأجل قبل كده مرة. لو التوصيل ما تمّش تاني الطلب هيتلغي.",
  failureReason: "السبب",
  selectReason: "اختار السبب",
  failureReasons: {
    CLIENT_NOT_AVAILABLE: "العميل مش موجود أو مبيردش",
    CLIENT_REFUSED: "العميل رفض يستلم",
    PAYMENT_NOT_READY: "العميل مش جاهز بالفلوس",
    SITE_NOT_READY: "الموقع مش جاهز للاستلام",
    OTHER: "سبب تاني",
  },
  failureNotes: "تفاصيل",
  failureNotesRequired: "اكتب التفاصيل — مطلوبة لما السبب «سبب تاني»",
  failureNotesPlaceholder: "مثلًا: روحنا الساعة 3 والبوابة كانت مقفولة",
  reasonRequired: "اختار سبب",
  confirmFailure: "ابعت البلاغ",
  failureReported: "البلاغ وصل لفريق المنصة",

  changedMeanwhile: "حالة الطلب اتغيرت من شوية، فحدّثنا الصفحة. راجعها وحاول تاني.",

  // Status guidance
  guidance: {
    ship: "جهّز الأصناف واشحنها للعميل، واختار حجم الشحنة وأنت بتسجل الشحن.",
    shipRescheduled: "فريق المنصة حدد ميعاد توصيل جديد. جهّز الطلب واشحنه تاني.",
    shipLate: "الطلب ده مستني الشحن من أكتر من يوم. اشحنه في أسرع وقت.",
    deliver: "الطلب في الطريق. لما العميل يستلم سجّل إنه اتسلّم، ولو التوصيل ما تمّش بلّغنا.",
    waitingPlatform: "مستني فريق المنصة يحدد ميعاد توصيل جديد",
    waitingPlatformHint: "مش مطلوب منك حاجة دلوقتي. هيوصلك إشعار أول ما يتحدد الميعاد.",
    delivered: "الطلب اتسلّم للعميل. مستحقك هيتحسب في حسابك مع المنصة.",
    cancelled: "الطلب ده اتلغى.",
    rejected: "الطلب ده اترفض.",
  },

  // Stepper
  progress: "مراحل الطلب",
  steps: {
    assigned: "اتعين لك",
    shipped: "اتشحن",
    delivered: "اتسلّم",
    deliveryFailed: "التوصيل ما تمّش",
    cancelled: "اتلغى",
    rejected: "اترفض",
  },

  // Sections
  customerSection: "العميل والتوصيل",
  customerInfo: "بيانات العميل",
  phone: "الموبايل",
  callCustomer: "اتصل بالعميل",
  deliveryAddress: "عنوان التوصيل",
  recipient: "المستلم",
  recipientPhone: "موبايل المستلم",
  openInMaps: "افتح في الخرائط",
  customerNotes: "ملاحظات العميل",
  paymentMethod: "طريقة الدفع",
  paymentMethodBalanceDue: "تحويل بنكي — يوجد رصيد للتحصيل عند التسليم",
  shipmentSizeLabel: "حجم الشحنة",
  shippingFeeHint: "سعر الشحن محسوب من جدول أسعار المنصة حسب الحجم والمسافة، والعميل بيدفعه للمندوب عند الاستلام، وده حقك بالكامل.",
  collectBreakdown: "متبقي المنتجات + الشحن",
  changeShipmentSize: "تعديل حجم الشحنة",
  repickTitle: "تعديل حجم الشحنة",
  saveShipmentSize: "حفظ الحجم",
  repickDescription: "اختار الحجم الصح للشحنة، وسعر الشحن والفاتورة هيتعدلوا تلقائي.",
  shipmentSizeUpdated: "تم تعديل حجم الشحنة",

  itemsSection: "الأصناف",
  itemsCount: "{n} صنف",
  item: "الصنف",
  quantity: "الكمية",
  yourUnitPrice: "سعرك للوحدة",
  agreedPrice: "السعر المتفق عليه وقت الطلب",
  lineTotal: "الإجمالي",

  moneySection: "الفلوس",
  owedToYou: "مستحقك",
  owedToYouHint: "بأسعارك، وبيتحسب لك في حسابك مع المنصة.",
  collectOnDelivery: "تحصّل من العميل عند التسليم",
  nothingToCollect: "مش هتحصّل حاجة — العميل دفع للمنصة",
  depositHeld: "العميل دفع مقدم {amount} للمنصة، هيتحسب لك في حسابك مع المنصة.",

  timelineSection: "سجل الطلب",
  timeline: {
    created: "الطلب اتعمل",
    assigned: "اتعين لك",
    accepted: "اتقبل",
    shipped: "اتشحن",
    delivered: "اتسلّم",
    deliveryFailed: "التوصيل ما تمّش",
    rescheduled: "اتحدد ميعاد توصيل جديد",
    cancelled: "اتلغى",
  },
  failureReasonLabel: "السبب: {reason}",
  cancellationReason: "سبب الإلغاء",

  documentsSection: "الورق",
  documentsHint: "اطبع إذن التسليم وابعته مع الشحنة.",
  printDeliveryNote: "اطبع إذن التسليم",
  printOrderDetails: "اطبع تفاصيل الطلب",
  printFailed: "معرفناش نفتح الطباعة. حاول تاني.",
  documentLoadFailed: "معرفناش نجهّز الورقة دي. حاول تاني.",

  // Legacy — still read by app/dashboard/project-orders/[id]. Delete when that page is rebuilt.
  clickToCall: "اضغط للاتصال",
  clickToEmail: "اضغط لإرسال إيميل",
  customerUnreachable: "العميل مش بيرد",
  customerRefused: "العميل رفض يستلم",
  wrongAddress: "العنوان غلط",
  damagedItems: "الأصناف فيها تلف",
  otherReason: "سبب آخر",
};
