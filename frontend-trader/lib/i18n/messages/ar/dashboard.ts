/** Home page (both audiences) + the verification and credit banners. */
export const dashboard = {
  title: "الرئيسية",
  greeting: "أهلاً يا {name}",
  greetingFallback: "أهلاً بيك",
  /** Kept for the interpolate() doc example. */
  welcomeBack: "أهلاً بيك يا {name}",
  subtitleSupplier: "دي خلاصة طلباتك ومنتجاتك.",
  subtitleFactory: "دي خلاصة عروض وطلبات الكبائن بتاعتك.",

  periodLabel: "الفترة",
  period7: "آخر 7 أيام",
  period30: "آخر 30 يوم",
  period90: "آخر 3 شهور",
  period365: "آخر سنة",

  // Supplier KPIs
  kpiToShip: "طلبات مطلوب تجهيزها",
  kpiToShipHint: "أقدم طلب وصلك {time}",
  kpiToShipNone: "مفيش طلبات مستنياك",
  kpiInDelivery: "في الطريق للعميل",
  kpiInDeliveryHint: "اتشحنت ولسه متسلّمتش",
  kpiDelivered: "اتسلّمت في الفترة",
  kpiSales: "مبيعاتك في الفترة",
  kpiSalesHint: "بأسعارك، للطلبات اللي اتسلّمت",
  kpiLowStock: "منتجات مخزونها قليل",
  kpiLowStockHint: "مخزونها خلص أو أقل من الحد الأدنى",
  kpiUnderReview: "منتجات قيد المراجعة",
  kpiUnderReviewHint: "مستنية موافقة فريق المنصة",

  // Needs your action
  actionTitle: "محتاج منك",
  actionDescription: "ابدأ بالأقدم علشان العميل ميستناش",
  actionShip: "جهّز الطلب واشحنه",
  actionDeliveryFailed: "التسليم فشل ومستني قرار فريق المنصة",
  actionReturn: "مرتجع مستني ردك",
  actionOrderNumber: "طلب رقم {number}",
  actionReturnNumber: "مرتجع رقم {number}",
  actionEmptyTitle: "مفيش حاجة مستنياك",
  actionEmptyDescription: "كل الطلبات والمرتجعات ماشية. هنبلغك أول ما يوصل جديد.",
  viewAllCount: "عرض الكل ({count})",

  // Recent orders
  recentOrders: "آخر الطلبات",
  recentOrdersEmptyTitle: "لسه مفيش طلبات",
  recentOrdersEmptyDescription: "أول ما عميل يطلب منتج من منتجاتك هيظهر هنا.",
  colOrder: "رقم الطلب",
  colDate: "التاريخ",
  colItems: "الأصناف",
  colYourAmount: "مستحقك",
  colYourPrice: "سعرك",
  colStatus: "الحالة",
  itemsCount: "{count} صنف",

  // Sales chart
  salesChartTitle: "مبيعاتك",
  salesChartDescription: "قيمة الطلبات اللي اتسلّمت بأسعارك",
  salesChartEmptyTitle: "مفيش مبيعات في الفترة دي",
  salesChartEmptyDescription: "جرّب فترة أطول، أو استنى أول طلب يتسلّم.",
  chartSalesSeries: "مبيعاتك",
  chartOrdersCount: "{count} طلب",

  // Top products
  topProducts: "الأكثر مبيعاً",
  topProductsDescription: "حسب قيمة مبيعاتك في الفترة",
  topProductsEmpty: "لسه مفيش مبيعات في الفترة دي",
  unitsSold: "{count} قطعة",

  // Low stock
  lowStockTitle: "مخزون محتاج يتزوّد",
  lowStockDescription: "حدّث المخزون علشان متفوّتش طلبات",
  lowStockEmptyTitle: "المخزون تمام",
  lowStockEmptyDescription: "مفيش منتج مخزونه خلص أو قليل.",
  stockLeft: "فاضل {count}",
  outOfStock: "المخزون خلص",
  minStock: "الحد الأدنى {count}",
  updateStock: "حدّث المخزون",

  // Quick actions
  quickActions: "إجراءات سريعة",
  addNewListing: "ضيف منتج",
  requestItem: "اطلب إضافة صنف",
  viewOrders: "شوف طلباتك",
  viewPendingAssignments: "طلبات مستنية ردك",
  viewCabinOrders: "عروض وطلبات الكبائن",
  manageCabinCatalog: "أسعار الكبائن",

  // Factory KPIs
  kpiOpenOffers: "عروض مستنية ردك",
  kpiOpenOffersHint: "أقرب ميعاد للرد {time}",
  kpiOpenOffersNone: "مفيش عروض مفتوحة",
  kpiInProduction: "طلبات في التصنيع",
  kpiInProductionHint: "مؤكدة أو جاري تصنيعها",
  kpiShipped: "اتشحنت",
  kpiShippedHint: "في الطريق للعميل",
  kpiPricing: "اكتمال أسعارك",
  kpiPricingHint: "{priced} من {total} اختيار متسعّر",
  kpiPricingReview: "راجع أسعارك",
  kpiPricingReviewHint: "معرفناش نحسب نسبة الاكتمال دلوقتي",

  // Factory offers
  offersTitle: "عروض مستنية ردك",
  offersDescription: "رد قبل الميعاد، وإلا العرض بيروح لمصنع تاني",
  offersEmptyTitle: "مفيش عروض مفتوحة دلوقتي",
  offersEmptyDescription: "أول ما عميل يطلب كابينة تناسبك هيوصلك عرض هنا.",
  offerRespondBy: "آخر ميعاد للرد {time}",
  cabinOrderNumber: "طلب {number}",
  viewOffers: "رد على العروض",

  // Factory recent orders
  recentCabinOrders: "آخر طلبات الكبائن",
  recentCabinOrdersEmptyTitle: "لسه مفيش طلبات كبائن",
  recentCabinOrdersEmptyDescription: "الطلبات اللي بتقبلها هتظهر هنا.",

  // Credit banner
  creditBlockedTitle: "استقبال الطلبات الجديدة واقف مؤقتاً",
  creditBlockedBody: "المستحق عليك للمنصة ({balance}) وصل للحد المسموح. سدّد المستحق والطلبات هترجع توصلك على طول.",
  creditNearTitle: "قربت توصل للحد المسموح",
  creditNearBody: "لو المستحق عليك للمنصة وصل للحد، الطلبات الجديدة هتقف لحد ما تسدّد.",
  creditUsageTitle: "المستحق عليك للمنصة",
  creditOwed: "المستحق عليك",
  creditLimitLabel: "الحد المسموح",
  creditUsedPercent: "{percent} من الحد",
  creditViewAccount: "الحساب مع المنصة",
  creditPayNow: "سدّد المستحق",

  // Verification banner
  verificationPendingTitle: "حسابك تحت المراجعة",
  verificationPendingBody: "منتجاتك مش هتظهر للعملاء لحد ما فريق المنصة يعتمد حسابك. الأسعار والكميات اللي بتضيفها بتتحفظ، بس المنتج هيظهر في الموقع «غير متاح حالياً» ومش هيوصلك طلبات.",
  verificationPendingBodyFactory: "مش هيوصلك عروض كبائن لحد ما فريق المنصة يعتمد حسابك. تقدر تجهّز أسعارك من دلوقتي.",
  verificationPendingHint: "لو عايز تستعجل أو تعرف المستندات المطلوبة، كلّم الدعم.",
  verificationContactSupport: "كلّم الدعم",
  verificationListingHidden: "مش ظاهر للعملاء",
};
