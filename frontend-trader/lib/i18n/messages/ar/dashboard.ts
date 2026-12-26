/** Home page (both audiences) + the verification and credit banners. */
export const dashboard = {
  title: "الرئيسية",
  greeting: "أهلًا يا {name}",
  greetingFallback: "أهلًا بك",
  /** Badge next to the name for a founding trader (supplier or factory). */
  foundingPartner: "تاجر مؤسس",
  foundingFactory: "مصنع مؤسس",
  foundingNote: "شريك مؤسس في مونترا: تصلك الطلبات الجديدة قبل غيرك.",
  /** Kept for the interpolate() doc example. */
  welcomeBack: "أهلًا بك يا {name}",
  subtitleSupplier: "هذا ملخص طلباتك ومنتجاتك.",
  guideTitle: "كل قطعة: أين تركب وكيف تعمل",
  guideBody: "افهم ما يطلبه العميل قبل أن تسعّره، على مصعد كامل ثلاثي الأبعاد.",
  guideOpen: "افتح دليل الصيانة",
  subtitleFactory: "هذا ملخص عروض وطلبات الكبائن الخاصة بك.",

  periodLabel: "الفترة",
  numbersTitle: "أرقامك",
  closes: "ينتهي",
  period7: "آخر 7 أيام",
  period30: "آخر 30 يومًا",
  period90: "آخر 3 شهور",
  period365: "آخر سنة",

  // Supplier KPIs
  kpiToShip: "طلبات مطلوب تجهيزها",
  kpiToShipHint: "أقدم طلب وصلك {time}",
  kpiToShipNone: "لا توجد طلبات بانتظارك",
  kpiInDelivery: "في الطريق للعميل",
  kpiInDeliveryHint: "تم شحنها ولم تُسلَّم بعد",
  kpiDelivered: "تم تسليمها في الفترة",
  kpiSales: "مبيعاتك في الفترة",
  kpiSalesHint: "بأسعارك، للطلبات التي تم تسليمها",
  kpiLowStock: "منتجات مخزونها قليل",
  kpiLowStockHint: "نفد مخزونها أو أقل من الحد الأدنى",
  kpiUnderReview: "منتجات قيد المراجعة",
  kpiUnderReviewHint: "بانتظار موافقة فريق المنصة",

  // Needs your action
  actionTitle: "مطلوب منك",
  actionDescription: "ابدأ بالأقدم حتى لا ينتظر العميل",
  actionShip: "جهّز الطلب واشحنه",
  actionDeliveryFailed: "فشل التسليم وبانتظار قرار فريق المنصة",
  actionReturn: "مرتجع بانتظار ردك",
  actionOrderNumber: "طلب رقم {number}",
  actionReturnNumber: "مرتجع رقم {number}",
  actionEmptyTitle: "لا يوجد ما ينتظرك",
  actionEmptyDescription: "كل الطلبات والمرتجعات تسير بشكل جيد. سنبلغك فور وصول جديد.",
  viewAllCount: "عرض الكل ({count})",
  actionCount: "{count} بانتظار ردّك — ابدأ بالأقدم",
  actionOpenInbox: "افتح الصندوق",

  // Recent orders
  recentOrders: "آخر الطلبات",
  recentOrdersEmptyTitle: "لا توجد طلبات بعد",
  recentOrdersEmptyDescription: "سيظهر هنا أول طلب من عميل على أحد منتجاتك.",
  colOrder: "رقم الطلب",
  colDate: "التاريخ",
  colItems: "الأصناف",
  colYourAmount: "مستحقك",
  colYourPrice: "سعرك",
  colStatus: "الحالة",
  itemsCount: "{count#صنف}",

  // Sales chart
  salesChartTitle: "مبيعاتك",
  salesChartDescription: "قيمة الطلبات التي تم تسليمها بأسعارك",
  salesChartEmptyTitle: "لا توجد مبيعات في هذه الفترة",
  salesChartEmptyDescription: "جرّب فترة أطول، أو انتظر تسليم أول طلب.",
  chartSalesSeries: "مبيعاتك",
  chartOrdersCount: "{count#طلب}",

  // Top products
  topProducts: "الأكثر مبيعاً",
  topProductsDescription: "حسب قيمة مبيعاتك في الفترة",
  topProductsEmpty: "لا توجد مبيعات بعد في هذه الفترة",
  unitsSold: "{count#قطعة}",

  // Low stock
  lowStockTitle: "مخزون يحتاج إلى تعزيز",
  lowStockDescription: "حدّث المخزون حتى لا تفوتك طلبات",
  lowStockEmptyTitle: "المخزون تمام",
  lowStockEmptyDescription: "لا يوجد منتج نفد مخزونه أو قلّ.",
  stockLeft: "المتبقي {count}",
  outOfStock: "نفد المخزون",
  minStock: "الحد الأدنى {count}",
  updateStock: "حدّث المخزون",

  // Quick actions
  quickActions: "إجراءات سريعة",
  addNewListing: "أضف منتجًا",
  requestItem: "اطلب إضافة صنف",
  viewOrders: "عرض طلباتك",
  viewPendingAssignments: "طلبات بانتظار ردك",
  viewCabinOrders: "عروض وطلبات الكبائن",
  manageCabinCatalog: "أسعار الكبائن",

  // Factory KPIs
  kpiOpenOffers: "عروض بانتظار ردك",
  kpiOpenOffersHint: "أقرب موعد للرد {time}",
  kpiOpenOffersNone: "لا توجد عروض مفتوحة",
  kpiInProduction: "طلبات في التصنيع",
  kpiInProductionHint: "مؤكدة أو جاري تصنيعها",
  kpiShipped: "تم شحنها",
  kpiShippedHint: "في الطريق للعميل",
  kpiPricing: "اكتمال أسعارك",
  kpiPricingHint: "{priced} من {total} اختيار مسعّر",
  kpiPricingReview: "راجع أسعارك",
  kpiPricingReviewHint: "تعذّر حساب نسبة الاكتمال الآن",

  // Factory offers
  offersTitle: "عروض بانتظار ردك",
  offersDescription: "ردّ قبل الموعد، وإلا انتقل العرض إلى مصنع آخر",
  offersEmptyTitle: "لا توجد عروض مفتوحة الآن",
  offersEmptyDescription: "سيصلك هنا عرض عندما يطلب عميل كابينة تناسبك.",
  offerRespondBy: "آخر موعد للرد {time}",
  cabinOrderNumber: "طلب {number}",
  viewOffers: "رد على العروض",

  // Factory recent orders
  recentCabinOrders: "آخر طلبات الكبائن",
  recentCabinOrdersEmptyTitle: "لا توجد طلبات كبائن بعد",
  recentCabinOrdersEmptyDescription: "ستظهر هنا الطلبات التي تقبلها.",

  // Credit banner
  creditBlockedTitle: "استقبال الطلبات الجديدة متوقف مؤقتًا",
  creditBlockedBody: "المستحق عليك للمنصة ({balance}) وصل إلى الحد المسموح. سدّد المستحق وستعود الطلبات إليك مباشرة.",
  creditNearTitle: "اقتربت من الحد المسموح",
  creditNearBody: "إذا وصل المستحق عليك للمنصة إلى الحد، تتوقف الطلبات الجديدة حتى تسدّد.",
  creditUsageTitle: "المستحق عليك للمنصة",
  creditOwed: "المستحق عليك",
  creditLimitLabel: "الحد المسموح",
  creditUsedPercent: "{percent} من الحد",
  creditViewAccount: "الحساب مع المنصة",
  creditPayNow: "سدّد المستحق",

  // Verification banner
  verificationPendingTitle: "حسابك تحت المراجعة",
  verificationPendingBody: "لن تظهر منتجاتك للعملاء حتى يعتمد فريق المنصة حسابك. الأسعار والكميات التي تضيفها تُحفظ، لكن سيظهر المنتج في الموقع «غير متاح حاليًا» ولن تصلك طلبات.",
  verificationPendingBodyFactory: "لن تصلك عروض كبائن حتى يعتمد فريق المنصة حسابك. يمكنك تجهيز أسعارك من الآن.",
  verificationPendingHint: "إذا أردت التعجيل أو معرفة المستندات المطلوبة، تواصل مع الدعم.",
  verificationContactSupport: "تواصل مع الدعم",
  verificationListingHidden: "غير ظاهر للعملاء",
  setup: {
    title: "جهّز حسابك",
    progress: "{done} من {total}",
    intro: "أكمل هذه الخطوات لتصلك الطلبات وتظهر أسعارك.",
    company: { title: "بيانات الشركة", hint: "اسم الشركة والسجل التجاري أو الرقم الضريبي ورقم الموبايل." },
    address: { title: "عنوان الاستلام", hint: "العنوان ومنطقة الاستلام، لنحسب الشحن بدقة." },
    listings: { title: "أضف منتجاتك وأسعارك", hint: "اختر الأصناف التي تبيعها وسعّرها، أو ارفع ملف Excel." },
    cabinPrices: { title: "سعّر الكبائن", hint: "اكتب أسعارك الأساسية وحدود المقاسات لتصلك العروض." },
    whatsapp: { title: "اربط واتساب", hint: "يصلك تنبيه على واتساب مع كل طلب جديد." },
    go: "ابدأ",
    done: "تم",
  },
};
