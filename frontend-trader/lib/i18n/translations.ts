// Translation dictionaries for Arabic and English - Trader Dashboard
export type Locale = 'ar' | 'en';

interface TranslationStructure {
  common: Record<string, string>;
  nav: Record<string, string>;
  dashboard: Record<string, any>;
  auth: Record<string, any>;
  listings: Record<string, any>;
  itemRequests: Record<string, string>;
  projects: Record<string, any>;
  orders: Record<string, any>;
  analytics: Record<string, any>;
  balance: Record<string, any>;
  settings: Record<string, any>;
  support: Record<string, any>;
  returns: Record<string, any>;
}

export type TranslationKeys = TranslationStructure;

export const translations: Record<Locale, TranslationStructure> = {
  ar: {
    // Common
    common: {
      loading: 'جاري التحميل...',
      error: 'حدث خطأ',
      success: 'تم بنجاح',
      save: 'حفظ',
      cancel: 'إلغاء',
      delete: 'حذف',
      edit: 'تعديل',
      view: 'عرض',
      search: 'بحث',
      filter: 'تصفية',
      sort: 'ترتيب',
      viewAll: 'عرض الكل',
      back: 'رجوع',
      next: 'التالي',
      previous: 'السابق',
      submit: 'إرسال',
      confirm: 'تأكيد',
      close: 'إغلاق',
      egp: 'ج.م',
      items: 'منتجات',
      orders: 'طلبات',
      total: 'الإجمالي',
      status: 'الحالة',
      actions: 'الإجراءات',
      date: 'التاريخ',
      refresh: 'تحديث',
      export: 'تصدير',
      sortBy: 'ترتيب حسب',
      newest: 'الأحدث أولاً',
      oldest: 'الأقدم أولاً',
      allOrders: 'جميع الطلبات',
      viewDetails: 'عرض التفاصيل',
    },

    // Navigation
    nav: {
      dashboard: 'لوحة التحكم',
      analytics: 'التحليلات',
      listings: 'منتجاتي',
      itemRequests: 'طلبات الأصناف',
      projects: 'المشاريع',
      projectOrders: 'طلبات المشاريع',
      orders: 'الطلبات',
      subOrders: 'الطلبات الفرعية',
      supplierOrders: 'طلبات الموردين',
      pendingAssignments: 'التعيينات المعلقة',
      balance: 'الرصيد',
      payouts: 'المدفوعات',
      returns: 'المرتجعات',
      settings: 'الإعدادات',
      support: 'الدعم',
      logout: 'تسجيل الخروج',
    },

    // Item Requests (supplier proposes new catalog items)
    itemRequests: {
      title: 'طلبات إضافة أصناف',
      subtitle: 'اطلب إضافة منتجات غير موجودة في الكتالوج',
      requestNew: 'طلب صنف جديد',
      name: 'اسم الصنف (إنجليزي)',
      nameAr: 'اسم الصنف (عربي)',
      description: 'الوصف',
      category: 'الفئة',
      categoryNote: 'ملاحظة عن الفئة (اختياري)',
      categoryNotePlaceholder: 'مثال: محتاج فئة جديدة باسم...',
      brand: 'الماركة',
      submit: 'إرسال الطلب',
      cancel: 'إلغاء',
      cancelRequest: 'سحب الطلب',
      similarFound: 'أصناف مشابهة موجودة بالفعل — أضف عرضك عليها بدلاً من طلب جديد:',
      addListingInstead: 'أضف عرضك على هذا الصنف',
      status: 'الحالة',
      statusPending: 'قيد المراجعة',
      statusApproved: 'تمت الموافقة',
      statusMerged: 'موجود بالفعل (تم الدمج)',
      statusRejected: 'مرفوض',
      statusCancelled: 'ملغي',
      rejectionReason: 'سبب الرفض',
      viewItem: 'عرض الصنف',
      empty: 'لا توجد طلبات بعد',
      submitted: 'تم إرسال الطلب بنجاح',
      cancelled: 'تم سحب الطلب',
      requiredFields: 'اسم الصنف والفئة مطلوبان',
      photos: 'صور المنتج',
      photosHint: 'أضف حتى 5 صور — تساعد الإدارة على مراجعة طلبك بسرعة',
      addPhotos: 'إضافة صور',
      uploading: 'جاري الرفع...',
      removePhoto: 'حذف الصورة',
      maxPhotos: 'الحد الأقصى 5 صور',
      uploadFailed: 'تعذر رفع الصورة',
    },

    // Dashboard
    dashboard: {
      title: 'لوحة التحكم',
      welcome: 'مرحباً بعودتك',
      welcomeBack: 'مرحباً بعودتك، {name}!',
      overview: 'نظرة عامة',
      quickActions: 'إجراءات سريعة',
      viewCabinOrders: 'طلبات الكابينة',
      viewCabinOrdersHint: 'الطلبات المطلوب تسعيرها أو تنفيذها',
      manageCabinCatalog: 'كتالوج الكابينة',
      manageCabinCatalogHint: 'الخامات والموديلات وأسعارك',
      addNewListing: 'إضافة منتج جديد',
      viewPendingAssignments: 'عرض التعيينات المعلقة',
      viewProjects: 'عرض المشاريع',
      recentOrders: 'الطلبات الأخيرة',
      noRecentOrders: 'لا توجد طلبات حديثة',
      
      // Stats Cards
      totalRevenue: 'إجمالي الإيرادات',
      averageOrderValue: 'متوسط قيمة الطلب',
      commissionOwed: 'العمولة المستحقة',
      totalOrders: 'إجمالي الطلبات',
      deliveredOrders: 'الطلبات المسلمة',
      projectOrders: 'طلبات المشاريع',
      fulfillmentRate: 'معدل التنفيذ',
      
      // Commission
      accruedCommission: 'عمولة مستحقة',
      invoicedCommission: 'عمولة مفوترة',
      paidCommission: 'عمولة مدفوعة',
      
      // Charts
      revenueTrend: 'اتجاه الإيرادات',
      ordersByStatus: 'الطلبات حسب الحالة',
      topProducts: 'المنتجات الأكثر مبيعاً',
      topCustomers: 'أفضل العملاء',
      reviewsRatings: 'التقييمات والمراجعات',
      
      // Period Selection
      last7Days: 'آخر 7 أيام',
      last30Days: 'آخر 30 يوم',
      last90Days: 'آخر 90 يوم',
      lastYear: 'آخر سنة',
      selectPeriod: 'اختر الفترة',
      
      // Alerts
      lowStockAlert: 'تنبيه مخزون منخفض',
      itemsBelowMinStock: '{count} منتج أقل من الحد الأدنى للمخزون',
      
      // Customer Stats
      totalCustomers: 'إجمالي العملاء',
      repeatCustomers: 'عملاء متكررون',
      repeatRate: 'معدل التكرار',
      
      // Reviews
      averageRating: 'متوسط التقييم',
      basedOnReviews: 'بناءً على {count} تقييم',

      // Credit Status
      creditUsageTitle: 'استخدام الحد الائتماني',
      creditCommissionBalance: 'رصيد العمولات المستحق',
      creditLimitLabel: 'الحد الائتماني',
      creditNoLimit: 'بدون حد',
      creditBlockedTitle: '⛔ تم إيقاف استقبال طلبات جديدة',
      creditBlockedBody: 'رصيد العمولات المستحق ({balance} ج) وصل للحد الائتماني ({limit} ج). سدّد فاتورتك لاستئناف الإسناد فوراً.',
      creditNearLimit: 'اقتربت من الحد الائتماني',
      creditPayInvoice: 'سداد الفاتورة',

      // Verification Status
      verificationPendingTitle: '⏳ حسابك تحت المراجعة',
      verificationPendingBody:
        'منتجاتك مش ظاهرة للعملاء لحد ما الإدارة تعتمد حسابك. الأسعار والكميات اللي بتضيفها بتتحفظ عندك، لكن المنتج بيظهر في الموقع "غير متاح حاليًا" ومش هيتسند لك أوردرات.',
      verificationPendingHint: 'للاستعجال أو الاستفسار عن المستندات المطلوبة، تواصل مع الدعم.',
      verificationContactSupport: 'تواصل مع الدعم',
      verificationListingHidden: 'مخفي عن العملاء',

      // Reliability
      reliabilityTitle: 'مؤشر الاعتمادية',
      reliabilityHint: 'بيتأثر بالرفض وفشل التسليم وبيتعافى مع التسليم الناجح',
      reliabilityRejections: 'مرات الرفض',
      reliabilityDeliveryFailures: 'مرات فشل التسليم',
    },

    // Auth
    auth: {
      login: {
        title: 'دخول الموردين ومصانع الكابينة',
        subtitle: 'ادخل إلى لوحة التحكم الخاصة بك',
        email: 'البريد الإلكتروني',
        emailPlaceholder: 'أدخل بريدك الإلكتروني',
        password: 'كلمة المرور',
        passwordPlaceholder: 'أدخل كلمة المرور',
        loginBtn: 'تسجيل الدخول',
        loggingIn: 'جاري تسجيل الدخول...',
        noAccount: 'الحسابات بيتم إنشاؤها عن طريق إدارة Montra. لو عايز تنضم كمورد أو مصنع كابينة، كلم الدعم.',
        loginSuccess: 'مرحباً بعودتك، {name}!',
        loginError: 'فشل تسجيل الدخول',
        onlyTraders: 'هذه اللوحة للموردين ومصانع الكابينة فقط',
      },
    },

    // Listings
    listings: {
      title: 'منتجاتي',
      myListings: 'منتجاتي',
      addNew: 'إضافة منتج جديد',
      newListing: 'منتج جديد',
      createListing: 'إنشاء منتج',
      creating: 'جاري الإنشاء...',
      editListing: 'تعديل المنتج',
      updateListing: 'تحديث المنتج',
      saving: 'جاري الحفظ...',
      saveChanges: 'حفظ التغييرات',
      deleteListing: 'حذف المنتج',
      confirmDelete: 'هل أنت متأكد من حذف هذا المنتج؟',
      noListings: 'لا توجد منتجات بعد',
      noListingsDescription: 'ابدأ بإضافة منتجك الأول',
      createListingDescription: 'إنشاء منتج لمنتج موجود',
      updatePricingDescription: 'تحديث معلومات التسعير والمخزون',
      
      // Form Sections
      itemSelection: 'اختيار المنتج',
      itemInformation: 'معلومات المنتج',
      pricingAndStock: 'التسعير والمخزون',
      
      // Form Fields
      item: 'المنتج',
      itemRequired: 'المنتج *',
      selectItem: 'اختر منتجاً',
      searchItems: 'ابحث عن المنتجات...',
      mustSelectItem: 'يجب اختيار منتج لإنشاء منتج.',
      itemName: 'اسم المنتج',
      itemNamePlaceholder: 'أدخل اسم المنتج',
      description: 'الوصف',
      descriptionPlaceholder: 'أدخل وصف المنتج',
      category: 'الفئة',
      selectCategory: 'اختر الفئة',
      brand: 'العلامة التجارية',
      
      supplierPrice: 'سعر المورد (ج.م)',
      supplierPriceRequired: 'سعر المورد (ج.م) *',
      supplierPriceDescription: 'السعر اللي بتكتبه هو اللي هتاخده كامل — المنصة بتضيف نسبتها على سعر العميل',
      price: 'السعر',
      pricePlaceholder: 'أدخل السعر',
      
      stock: 'المخزون',
      stockRequired: 'المخزون *',
      stockPlaceholder: 'أدخل الكمية المتاحة',
      
      leadTimeDays: 'وقت التسليم (أيام)',
      leadTimeDaysRequired: 'وقت التسليم (أيام) *',
      leadTimeDaysPlaceholder: '7',
      
      minStock: 'الحد الأدنى للمخزون',
      minStockPlaceholder: 'أدخل الحد الأدنى',
      sku: 'رمز المنتج (SKU)',
      skuPlaceholder: 'أدخل رمز المنتج',
      images: 'الصور',
      uploadImages: 'رفع الصور',
      specifications: 'المواصفات',
      addSpecification: 'إضافة مواصفة',
      specKey: 'المفتاح',
      specValue: 'القيمة',
      
      // Status
      status: 'الحالة',
      active: 'نشط',
      inactive: 'غير نشط',
      pendingReview: 'قيد المراجعة',
      outOfStock: 'نفذ من المخزون',
      lowStock: 'مخزون منخفض',

      // Price deviation guard
      priceGuardReviewTitle: 'تم تعليق القائمة للمراجعة',
      priceGuardReviewMessage: 'سعرك أبعد كثيرًا عن سعر السوق لهذا الصنف — سيراجعه فريق المنصة قبل تفعيله.',
      priceGuardWarnMessage: 'تنبيه: سعرك يبعد حوالي {pct}% عن وسيط أسعار السوق. تأكد أنه صحيح.',
      priceHistory: 'سجل تغيّر الأسعار',
      priceHistoryEmpty: 'لا يوجد تغييرات مسجلة',
      priceHistoryOld: 'السعر السابق',
      priceHistoryNew: 'السعر الجديد',
      priceHistoryDeviation: 'الانحراف',
      priceHistorySource: 'المصدر',
      // Excel import preview
      importPreviewTitle: 'مراجعة ملف الأسعار قبل الاعتماد',
      importPreviewSubtitle: 'راجع الصفوف المشبوهة قبل تطبيق التغييرات',
      importPreviewConfirm: 'اعتماد الاستيراد',
      importPreviewCancel: 'إلغاء',
      importColCurrent: 'السعر الحالي',
      importColNew: 'السعر الجديد',
      importColVerdict: 'النتيجة',
      importVerdictOk: 'سليم',
      importVerdictWarn: 'مرتفع الانحراف',
      importVerdictReview: 'سيُعلّق للمراجعة',
      importVerdictError: 'خطأ',
      importSummaryFlagged: 'صف(وف) ستُعلّق للمراجعة بسبب انحراف السعر',
      importNothingToApply: 'لا يوجد صفوف صالحة للاستيراد',
      importCompleted: 'اكتمل الاستيراد',
      importFlaggedNote: 'منها {n} قيد المراجعة',

      // Actions & Messages
      pleaseSelectItem: 'الرجاء اختيار منتج',
      failedToLoadItems: 'فشل تحميل المنتجات المتاحة',
      failedToLoadListing: 'فشل تحميل المنتج',
      listingCreated: 'تم إنشاء المنتج بنجاح',
      listingUpdated: 'تم تحديث المنتج بنجاح',
      listingDeleted: 'تم حذف المنتج',
      failedToCreateListing: 'فشل إنشاء المنتج',
      failedToUpdateListing: 'فشل تحديث المنتج',
      
      // Stats
      totalListings: 'إجمالي المنتجات',
      activeListings: 'منتجات نشطة',
      inactiveListings: 'منتجات غير نشطة',
      lowStockItems: 'منتجات بمخزون منخفض',
    },

    // Projects
    projects: {
      title: 'المشاريع',
      myProjects: 'مشاريعي',
      availableProjects: 'المشاريع المتاحة',
      projectDetails: 'تفاصيل المشروع',
      submitOffer: 'تقديم عرض',
      editOffer: 'تعديل العرض',
      viewOffer: 'عرض العرضي',
      myOffer: 'عرضي',
      
      // Offer Form
      offerPrice: 'سعر العرض',
      offerPricePlaceholder: 'أدخل سعر العرض الإجمالي',
      deliveryTime: 'وقت التسليم',
      deliveryTimePlaceholder: 'أدخل عدد الأيام',
      days: 'يوم',
      notes: 'ملاحظات',
      notesPlaceholder: 'أضف أي ملاحظات أو تفاصيل إضافية',
      itemPrices: 'أسعار المنتجات',
      itemName: 'اسم المنتج',
      quantity: 'الكمية',
      unitPrice: 'سعر الوحدة',
      totalPrice: 'السعر الإجمالي',
      
      // Status
      status: {
        pending: 'قيد المراجعة',
        quoted: 'تم تقديم عروض',
        accepted: 'تم القبول',
        rejected: 'مرفوض',
        inProgress: 'قيد التنفيذ',
        completed: 'مكتمل',
        cancelled: 'ملغي',
        draft: 'مسودة',
        pendingQuotes: 'في انتظار العروض',
        ordered: 'تم الطلب',
      },
      
      // Messages
      offerSubmitted: 'تم تقديم العرض بنجاح',
      offerUpdated: 'تم تحديث العرض بنجاح',
      offerAccepted: 'تم قبول عرضك!',
      offerRejected: 'تم رفض عرضك',
      noProjects: 'لا توجد مشاريع متاحة',
      noProjectsDescription: 'سيتم إشعارك عند توفر مشاريع جديدة',
      notFound: 'المشروع غير موجود',
      
      // Details
      projectName: 'اسم المشروع',
      projectDescription: 'وصف المشروع',
      deliveryAddress: 'عنوان التسليم',
      expectedDelivery: 'التسليم المتوقع',
      customerName: 'اسم العميل',
      createdAt: 'تاريخ الإنشاء',
      offersCount: '{count} عرض',
      myOfferStatus: 'حالة عرضي',
      
      // Project Info
      buildings: 'المباني',
      buildingsCount: 'عدد المباني',
      floors: 'الأدوار',
      floorsPerBuilding: 'لكل مبنى',
      elevators: 'المصاعد',
      elevatorsCount: 'إجمالي المصاعد',
      totalElevators: 'إجمالي المصاعد',
      offers: 'العروض',
      offersSubmitted: 'عروض مقدمة',
      
      // Customer Info
      customerInfo: 'معلومات العميل',
      name: 'الاسم',
      email: 'البريد الإلكتروني',
      phone: 'الهاتف',
      
      // Order Info
      orderInfo: 'معلومات الطلب',
      orderNumber: 'رقم الطلب',
      orderStatus: 'حالة الطلب',
      orderTotal: 'الإجمالي',
      itemsCount: 'عدد المنتجات',
      viewDetails: 'عرض التفاصيل',
      
      // Commission
      platformCommission: 'عمولة المنصة',
      commissionRate: 'نسبة العمولة',
      commissionAccrued: 'عمولة مستحقة',
      accrued: 'مستحقة',
      
      // Delivery Status
      deliveryStatus: 'حالة التوصيل',
      shipped: 'تم الشحن',
      delivered: 'تم التوصيل',
      deliveryFailed: 'فشل التوصيل',
      failureReason: 'السبب',
      
      // BOM
      bomItems: 'قائمة المواد (BOM)',
      bomItemsCount: '{count} منتج',
      productRole: 'دور المنتج',
      category: 'الفئة',
      code: 'كود',
      requiredQuantity: 'الكمية المطلوبة',
      
      // Specifications
      specifications: 'المواصفات الفنية للمصاعد',
      elevator: 'مصعد',
      capacity: 'الحمولة',
      speed: 'السرعة',
      stops: 'عدد الوقفات',
      doorType: 'نوع الباب',
      machineType: 'نوع الماكينة',
      controlType: 'نوع التحكم',
      cabinType: 'نوع الكابينة',
      driveType: 'نوع المحرك',
      
      // Actions
      back: 'رجوع',
      refresh: 'تحديث',
      export: 'تصدير',
      
      // Additional keys for projects list
      totalProjects: 'إجمالي المشاريع',
      projectValue: 'قيمة',
      draft: 'مسودة',
      inProgress: 'قيد الإنشاء',
      pending: 'منتظرة',
      quotesSubmitted: 'تم تقديم العروض',
      readyToOrder: 'جاهزة للطلب',
      active: 'نشطة',
      inactive: 'غير نشطة',
      highestValue: 'الأعلى قيمة',
      searchProjects: 'بحث في المشاريع...',
      customer: 'العميل',
      date: 'التاريخ',
      value: 'القيمة',
      bomList: 'قائمة المواد (BOM)',
      product: 'منتج',
      technicalSpecs: 'المواصفات الفنية للمصاعد',
      perBuilding: 'لكل مبنى',
      itemCount: 'عدد المنتجات',
      reason: 'السبب',
      projectOrder: 'طلب مشروع',
      
      // Project Order Details
      projectOrderDetails: 'تفاصيل طلب المشروع',
      projectOrderNumber: 'طلب مشروع',
      orderCreated: 'تم الإنشاء',
      progressStepper: 'مراحل الطلب',
      financialSummary: 'الملخص المالي',
      supplierDues: 'مستحقات المورد',
      amountTransferred: 'المبلغ المحول لك',
      totalMargin: 'إجمالي الهامش',
      shippingCostLabel: 'تكلفة الشحن',
      deliveryExpenses: 'مصاريف التوصيل',
      orderTotalLabel: 'إجمالي الطلب',
      customerPrice: 'السعر للعميل',
      trackingHistory: 'سجل التتبع',
      shippedOn: 'تم الشحن',
      deliveredOn: 'تم التوصيل',
      deliveryFailedOn: 'فشل التسليم',
      customerData: 'بيانات العميل',
      customerInformation: 'معلومات العميل',
      phoneNumber: 'رقم الهاتف',
      emailAddress: 'البريد الإلكتروني',
      deliveryAddressLabel: 'عنوان التوصيل',
      openMaps: 'فتح في الخرائط',
      customerNotesLabel: 'ملاحظات العميل',
      paymentMethodLabel: 'طريقة الدفع',
      cashOnDelivery: 'الدفع عند الاستلام',
      electronicPayment: 'دفع إلكتروني',
      productDetailsLabel: 'تفاصيل المنتجات',
      productsCount: 'عدد المنتجات',
      productName: 'المنتج',
      quantityLabel: 'الكمية',
      supplierPriceUnit: 'سعر المورد (للوحدة)',
      sellingPriceUnit: 'سعر البيع (للوحدة)',
      totalAmount: 'الإجمالي',
      quickActionsLabel: 'إجراءات سريعة',
      printInvoiceBtn: 'طباعة الفاتورة',
      deliveryNoteBtn: 'إذن تسليم',
      updateStatusBtn: 'تحديث الحالة إلى',
      reportFailureBtn: 'إبلاغ عن فشل تسليم',
      updateStatusTitle: 'تحديث حالة الطلب',
      statusChangeConfirm: 'سيتم تغيير حالة الطلب إلى',
      confirmUpdateBtn: 'تأكيد التحديث',
      statusUpdated: 'تم تحديث الحالة بنجاح',
      statusUpdateError: 'فشل تحديث الحالة',
      reportFailureTitle: 'الإبلاغ عن فشل التسليم',
      reportFailureDesc: 'يرجى توضيح سبب عدم القدرة على تسليم الطلب',
      mainReasonLabel: 'السبب الرئيسي',
      selectFailureReason: 'اختر سبب الرفض/الفشل',
      additionalNotesLabel: 'ملاحظات إضافية',
      writeMoreDetails: 'اكتب مزيد من التفاصيل...',
      confirmFailureBtn: 'تأكيد الفشل',
      failureReportSuccess: 'تم الإبلاغ عن فشل التسليم',
      failureReportError: 'فشل العملية',
      printInvoiceError: 'فشل طباعة الفاتورة',
      printDeliveryNoteError: 'فشل طباعة إذن التسليم',
      loadingOrderData: 'جاري تحميل البيانات...',
      loadOrderError: 'فشل تحميل تفاصيل الطلب',
      notAvailable: 'غير متوفر',
      skuLabel: 'SKU',
    },

    // Orders
    orders: {
      title: 'الطلبات',
      myOrders: 'طلباتي',
      orderDetails: 'تفاصيل الطلب',
      orderNumber: 'رقم الطلب',
      orderDate: 'تاريخ الطلب',
      orderTotal: 'إجمالي الطلب',
      orderStatus: 'حالة الطلب',
      customerName: 'اسم العميل',
      shippingAddress: 'عنوان الشحن',
      paymentMethod: 'طريقة الدفع',
      paymentStatus: 'حالة الدفع',
      orderHistory: 'سجل الطلبات',
      assignmentHistory: 'سجل التعيينات',
      
      // Status
      status: {
        pending: 'قيد الانتظار',
        confirmed: 'مؤكد',
        processing: 'قيد المعالجة',
        assigned: 'تم التعيين',
        deliveryFailed: 'فشل التسليم',
        reScheduled: 'تمت إعادة الجدولة',
        cashReceived: 'تم تحصيل المبلغ',
        shipped: 'تم الشحن',
        delivered: 'تم التسليم',
        cancelled: 'ملغي',
        returned: 'مرتجع',
        accepted: 'مقبول',
        rejected: 'مرفوض',
        timeout: 'انتهت المهلة',
      },
      
      // Actions
      confirmOrder: 'تأكيد الطلب',
      markAsShipped: 'تحديد كمشحون',
      markAsDelivered: 'تحديد كمسلم',
      cancelOrder: 'إلغاء الطلب',
      viewInvoice: 'عرض الفاتورة',
      printInvoice: 'طباعة الفاتورة',
      contactCustomer: 'التواصل مع العميل',
      
      // Messages
      orderConfirmed: 'تم تأكيد الطلب',
      orderShipped: 'تم تحديد الطلب كمشحون',
      orderDelivered: 'تم تحديد الطلب كمسلم',
      orderCancelled: 'تم إلغاء الطلب',
      confirmCancel: 'هل أنت متأكد من إلغاء هذا الطلب؟',
      
      // Filters
      allOrders: 'جميع الطلبات',
      pendingOrders: 'طلبات معلقة',
      activeOrders: 'طلبات نشطة',
      completedOrders: 'طلبات مكتملة',
      
      // Empty State
      noOrders: 'لا توجد طلبات',
      noOrdersDescription: 'ستظهر طلباتك هنا',
      noAssignmentsHistory: 'لا يوجد سجل تعيينات',
      
      // Items
      orderItems: 'منتجات الطلب',
      itemName: 'اسم المنتج',
      quantity: 'الكمية',
      price: 'السعر',
      subtotal: 'المجموع الفرعي',
      shipping: 'الشحن',
      total: 'الإجمالي',
      
      // Assignment History
      assignedAt: 'تم التعيين في',
      respondedAt: 'تم الرد في',
      timeoutWas: 'كانت المهلة',
      attempt: 'محاولة',
      score: 'النقاط',
      all: 'الكل',
      
      // Sub Order Details
      subOrderDetails: 'تفاصيل الطلب الفرعي',
      financialSummary: 'الملخص المالي',
      supplierAmount: 'مستحقات المورد',
      supplierAmountDesc: 'المبلغ المحول لك',
      platformCommission: 'عمولة المنصة',
      totalMargin: 'إجمالي الهامش',
      shippingCost: 'تكلفة الشحن',
      deliveryCost: 'مصاريف التوصيل',
      orderTotalForCustomer: 'إجمالي الطلب',
      priceForCustomer: 'السعر للعميل',
      trackingLog: 'سجل التتبع',
      
      // Customer Info
      customerInfo: 'بيانات العميل',
      customerDetails: 'معلومات العميل',
      deliveryAddress: 'عنوان التوصيل',
      openInMaps: 'فتح في الخرائط',
      customerNotes: 'ملاحظات العميل',
      clickToCall: 'اضغط للاتصال',
      clickToEmail: 'اضغط لإرسال بريد',
      
      // Actions
      quickActions: 'إجراءات سريعة',
      deliveryNote: 'إذن تسليم',
      updateStatusTo: 'تحديث الحالة إلى',
      reportDeliveryFailure: 'إبلاغ عن فشل تسليم',
      
      // Status Update Dialog
      updateOrderStatus: 'تحديث حالة الطلب',
      statusWillChange: 'سيتم تغيير حالة الطلب إلى',
      confirmUpdate: 'تأكيد التحديث',
      statusUpdatedSuccess: 'تم تحديث الحالة بنجاح',
      statusUpdateFailed: 'فشل تحديث الحالة',
      areSure: 'هل أنت متأكد من المتابعة؟',
      
      // Delivery Failure
      reportFailure: 'الإبلاغ عن فشل التسليم',
      failureReasonPrompt: 'يرجى توضيح سبب عدم القدرة على تسليم الطلب',
      mainReason: 'السبب الرئيسي',
      selectReason: 'اختر سبب الرفض/الفشل',
      additionalNotes: 'ملاحظات إضافية',
      writeDetails: 'اكتب مزيد من التفاصيل...',
      confirmFailure: 'تأكيد الفشل',
      failureReported: 'تم الإبلاغ عن فشل التسليم',
      operationFailed: 'فشل العملية',
      
      // Failure Reasons
      customerUnreachable: 'العميل لا يرد',
      customerRefused: 'العميل رفض الاستلام',
      wrongAddress: 'العنوان غير صحيح',
      damagedItems: 'تلف في المنتجات',
      otherReason: 'سبب آخر',
      
      // Items Table
      productDetails: 'تفاصيل المنتجات',
      product: 'المنتج',
      supplierPricePerUnit: 'سعر المورد (للوحدة)',
      sellingPricePerUnit: 'سعر البيع (للوحدة)',
      itemsCount: 'عدد المنتجات',
      
      // Progress
      loadingData: 'جاري تحميل البيانات...',
      processing: 'جاري المعالجة...',
      createdOn: 'تم الإنشاء',
    },

    // Analytics
    analytics: {
      title: 'التحليلات',
      overview: 'نظرة عامة',
      salesAnalytics: 'تحليلات المبيعات',
      productAnalytics: 'تحليلات المنتجات',
      customerAnalytics: 'تحليلات العملاء',
      
      // Metrics
      revenue: 'الإيرادات',
      orders: 'الطلبات',
      customers: 'العملاء',
      averageOrderValue: 'متوسط قيمة الطلب',
      conversionRate: 'معدل التحويل',
      
      // Charts
      revenueOverTime: 'الإيرادات عبر الزمن',
      ordersByStatus: 'الطلبات حسب الحالة',
      topSellingProducts: 'المنتجات الأكثر مبيعاً',
      salesByCategory: 'المبيعات حسب الفئة',
      customerGrowth: 'نمو العملاء',
      
      // Period
      today: 'اليوم',
      yesterday: 'أمس',
      last7Days: 'آخر 7 أيام',
      last30Days: 'آخر 30 يوم',
      last90Days: 'آخر 90 يوم',
      thisMonth: 'هذا الشهر',
      lastMonth: 'الشهر الماضي',
      thisYear: 'هذا العام',
      custom: 'مخصص',
      
      // Export
      exportData: 'تصدير البيانات',
      exportCSV: 'تصدير CSV',
      exportPDF: 'تصدير PDF',
      exportExcel: 'تصدير Excel',
    },

    // Balance & Payouts
    balance: {
      title: 'الرصيد',
      positionTitle: 'حسابك مع المنصة',
      positionOwedToPlatform: 'عليك للمنصة',
      positionOwedToPlatformHint: 'بيتسدد بالفاتورة الشهرية — حوّل المبلغ والإدارة هتأكد السداد.',
      positionOwedToYou: 'المنصة مديونة لك',
      positionOwedToYouHint: 'هيتحول لك، والإدارة هتسجل التحويل هنا.',
      positionSettled: 'حسابك متصفّي — مفيش مستحقات',
      unpaidInvoices: 'فواتير لم تُسدَّد',
      invoiceNumber: 'رقم الفاتورة',
      dueDate: 'تاريخ الاستحقاق',
      amount: 'المبلغ',
      invoiceIssued: 'مستحقة',
      invoiceOverdue: 'متأخرة',
      ledgerTitle: 'حركة الحساب',
      ledgerEmpty: 'لا توجد حركات بعد',
      ledgerBalanceAfter: 'الرصيد بعدها',
      entryAccrued: 'عمولة على طلب مُسلَّم',
      entryPaid: 'سداد للمنصة',
      entryDepositPayable: 'عربون محجوز لك عند المنصة',
      entryPayout: 'تحويل من المنصة لك',
      entryReversed: 'استرداد عمولة (مرتجع)',
      entryWaived: 'إعفاء من العمولة',
      waivedCommission: 'عمولة معفاة',
      orderType: 'نوع الطلب',
      currentBalance: 'الرصيد الحالي',
      availableBalance: 'الرصيد المتاح',
      pendingBalance: 'رصيد معلق',
      totalEarnings: 'إجمالي الأرباح',
      
      // Commission
      commissionOwed: 'العمولة المستحقة',
      accruedCommission: 'عمولة مستحقة',
      invoicedCommission: 'عمولة مفوترة',
      paidCommission: 'عمولة مدفوعة',
      
      // Payouts
      payouts: 'المدفوعات',
      requestPayout: 'طلب سحب',
      payoutHistory: 'سجل المدفوعات',
      payoutAmount: 'مبلغ السحب',
      payoutMethod: 'طريقة السحب',
      payoutStatus: 'حالة السحب',
      
      // Status
      status: {
        pending: 'قيد الانتظار',
        processing: 'قيد المعالجة',
        assigned: 'تم التعيين',
        deliveryFailed: 'فشل التسليم',
        reScheduled: 'تمت إعادة الجدولة',
        cashReceived: 'تم تحصيل المبلغ',
        completed: 'مكتمل',
        failed: 'فشل',
        cancelled: 'ملغي',
      },
      
      // Messages
      payoutRequested: 'تم طلب السحب بنجاح',
      minimumPayout: 'الحد الأدنى للسحب: {amount} ج.م',
      insufficientBalance: 'رصيد غير كافٍ',
      
      // Bank Details
      bankDetails: 'تفاصيل البنك',
      bankName: 'اسم البنك',
      accountNumber: 'رقم الحساب',
      accountHolder: 'اسم صاحب الحساب',
      iban: 'رقم الآيبان',
      updateBankDetails: 'تحديث تفاصيل البنك',
    },

    // Settings
    settings: {
      title: 'الإعدادات',
      profile: 'الملف الشخصي',
      company: 'معلومات الشركة',
      companyDescription: 'وصف الشركة',
      bankDetails: 'تفاصيل البنك',
      notifications: 'الإشعارات',
      security: 'الأمان',
      
      // Profile
      name: 'الاسم',
      email: 'البريد الإلكتروني',
      phone: 'رقم الهاتف',
      avatar: 'الصورة الشخصية',
      uploadAvatar: 'رفع صورة',
      
      // Company
      companyName: 'اسم الشركة',
      companyLogo: 'شعار الشركة',
      uploadLogo: 'رفع الشعار (PNG, JPG - حد أقصى 5MB)',
      commercialRecord: 'السجل التجاري',
      taxId: 'الرقم الضريبي',
      address: 'العنوان',
      city: 'المدينة',
      governorate: 'المحافظة',
      pickupLocation: 'موقع الاستلام',
      selectPickupLocation: 'اختر موقع الاستلام',
      
      // Notifications
      emailNotifications: 'إشعارات البريد الإلكتروني',
      smsNotifications: 'إشعارات الرسائل النصية',
      orderNotifications: 'إشعارات الطلبات',
      projectNotifications: 'إشعارات المشاريع',
      paymentNotifications: 'إشعارات الدفع',
      
      // Security
      changePassword: 'تغيير كلمة المرور',
      currentPassword: 'كلمة المرور الحالية',
      newPassword: 'كلمة المرور الجديدة',
      confirmPassword: 'تأكيد كلمة المرور',
      twoFactorAuth: 'المصادقة الثنائية',
      enable2FA: 'تفعيل المصادقة الثنائية',
      
      // Messages
      profileUpdated: 'تم تحديث الملف الشخصي',
      companyUpdated: 'تم تحديث معلومات الشركة',
      passwordChanged: 'تم تغيير كلمة المرور',
      settingsSaved: 'تم حفظ الإعدادات',
      
      // Descriptions
      profileDescription: 'قم بتحديث معلومات حسابك الشخصي',
      companyInfoDescription: 'إدارة معلومات شركتك والتفاصيل التجارية',
      securityDescription: 'قم بتحديث كلمة المرور الخاصة بك',
    },

    // Support
    support: {
      title: 'الدعم',
      myTickets: 'تذاكري',
      createTicket: 'إنشاء تذكرة',
      ticketDetails: 'تفاصيل التذكرة',
      backToTickets: 'العودة للتذاكر',
      searchPlaceholder: 'البحث في التذاكر...',
      
      // Form
      subject: 'الموضوع',
      subjectPlaceholder: 'أدخل موضوع التذكرة',
      message: 'الرسالة',
      messagePlaceholder: 'اشرح مشكلتك بالتفصيل',
      category: 'الفئة',
      categoryPlaceholder: 'اختر الفئة (اختياري)',
      priority: 'الأولوية',
      attachments: 'المرفقات',
      createdAt: 'تاريخ الإنشاء',
      lastUpdated: 'آخر تحديث',
      creating: 'جاري الإنشاء...',
      
      // Priority
      low: 'منخفضة',
      medium: 'متوسطة',
      high: 'عالية',
      urgent: 'عاجلة',
      
      // Status
      status: {
        open: 'مفتوحة',
        inProgress: 'قيد المعالجة',
        resolved: 'محلولة',
        closed: 'مغلقة',
      },
      
      // Messages
      ticketCreated: 'تم إنشاء التذكرة بنجاح',
      ticketUpdated: 'تم تحديث التذكرة',
      replyAdded: 'تم إضافة الرد',
      createTicketError: 'فشل إنشاء التذكرة',
      
      // Empty State
      noTickets: 'لا توجد تذاكر',
      noTicketsDescription: 'ستظهر تذاكر الدعم الخاصة بك هنا',
      
      // Actions
      reply: 'رد',
      closeTicket: 'إغلاق التذكرة',
      reopenTicket: 'إعادة فتح التذكرة',
    },

    // Returns
    returns: {
      title: 'المرتجعات',
      myReturns: 'مرتجعاتي',
      returnDetails: 'تفاصيل المرتجع',
      returnRequest: 'طلب إرجاع',
      manageReturns: 'إدارة طلبات المرتجعات والاستبدالات',
      
      // Stats
      totalReturns: 'إجمالي المرتجعات',
      newRequests: 'طلبات جديدة',
      completed: 'مكتملة',
      
      // List
      returnsList: 'قائمة المرتجعات',
      allStatuses: 'جميع الحالات',
      splitOrder: 'جزء من طلب مقسّم',
      requestDate: 'تاريخ الطلب',
      viewDetails: 'عرض التفاصيل',
      loadError: 'فشل تحميل المرتجعات',
      
      // Status
      status: {
        pending: 'قيد المراجعة',
        approved: 'موافق عليه',
        rejected: 'مرفوض',
        received: 'تم الاستلام',
        refunded: 'تم الاسترداد',
      },
      
      // Details
      returnStatus: 'حالة المرتجع',
      customerInfo: 'معلومات العميل',
      returnReason: 'سبب المرتجع',
      returnType: 'نوع المرتجع',
      returnItems: 'المنتجات المراد إرجاعها',
      manageReturn: 'إدارة المرتجع',
      backToReturns: 'العودة للمرتجعات',
      
      // Actions
      approveReturn: 'الموافقة على الإرجاع',
      rejectReturn: 'رفض الإرجاع',
      markAsReceived: 'تحديد كمستلم',
      processRefund: 'معالجة الاسترداد',
      startProcessing: 'بدء المعالجة',
      completeReturn: 'إكمال المرتجع',
      approve: 'الموافقة',
      reject: 'الرفض',
      
      // Messages
      returnApproved: 'تم الموافقة على الإرجاع',
      returnRejected: 'تم رفض الإرجاع',
      returnReceived: 'تم تحديد الإرجاع كمستلم',
      refundProcessed: 'تم معالجة الاسترداد',
      statusUpdated: 'تم تحديث حالة المرتجع إلى {status}',
      cannotUpdate: 'لا يمكن تحديث حالة المرتجع المكتمل أو الملغي',
      updateError: 'فشل تحديث حالة المرتجع',
      processing: 'جاري المعالجة...',
      
      // Details
      orderNumber: 'رقم الطلب',
      returnDate: 'تاريخ الإرجاع',
      refundAmount: 'مبلغ الاسترداد',
      requestedAt: 'تاريخ الطلب',
      reviewedAt: 'تاريخ المراجعة',
      completedAt: 'تاريخ الإكمال',
      shippingError: 'شحن خاطئ',
      exchange: 'استبدال',
      return: 'إرجاع',
      quantity: 'الكمية',
      exchangeItem: 'المنتج البديل',
      notes: 'ملاحظات (اختياري)',
      addNotes: 'أضف ملاحظات للمرتجع...',
      splitOrderInfo: 'هذا المرتجع جزء من طلب إرجاع أكبر تم تقسيمه حسب الموردين. أنت ترى فقط الجزء المتعلق بمنتجاتك.',
      splitOrderTitle: 'طلب إرجاع مقسّم',
      viewOrder: 'عرض الطلب',
      viewSubOrder: 'عرض الطلب الفرعي',
      
      // Empty State
      noReturns: 'لا توجد مرتجعات',
      noReturnsDescription: 'ستظهر طلبات الإرجاع هنا',
    },
  },

  en: {
    // Common
    common: {
      loading: 'Loading...',
      error: 'An error occurred',
      success: 'Success',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      view: 'View',
      search: 'Search',
      filter: 'Filter',
      sort: 'Sort',
      viewAll: 'View all',
      back: 'Back',
      next: 'Next',
      previous: 'Previous',
      submit: 'Submit',
      confirm: 'Confirm',
      close: 'Close',
      egp: 'EGP',
      items: 'items',
      orders: 'orders',
      total: 'Total',
      status: 'Status',
      actions: 'Actions',
      date: 'Date',
      refresh: 'Refresh',
      export: 'Export',
      sortBy: 'Sort by',
      newest: 'Newest first',
      oldest: 'Oldest first',
      allOrders: 'All Orders',
      viewDetails: 'View Details',
    },

    // Navigation
    nav: {
      dashboard: 'Dashboard',
      analytics: 'Analytics',
      listings: 'My Listings',
      itemRequests: 'Item Requests',
      projects: 'Projects',
      projectOrders: 'Project Orders',
      orders: 'Orders',
      subOrders: 'Sub Orders',
      supplierOrders: 'Supplier Orders',
      pendingAssignments: 'Pending Assignments',
      balance: 'Balance',
      payouts: 'Payouts',
      returns: 'Returns',
      settings: 'Settings',
      support: 'Support',
      logout: 'Logout',
    },

    // Item Requests (supplier proposes new catalog items)
    itemRequests: {
      title: 'Item Requests',
      subtitle: 'Request products that are not in the catalog yet',
      requestNew: 'Request New Item',
      name: 'Item name (English)',
      nameAr: 'Item name (Arabic)',
      description: 'Description',
      category: 'Category',
      categoryNote: 'Category note (optional)',
      categoryNotePlaceholder: 'e.g. needs a new category called...',
      brand: 'Brand',
      submit: 'Submit Request',
      cancel: 'Cancel',
      cancelRequest: 'Withdraw Request',
      similarFound: 'Similar items already exist — add your listing instead:',
      addListingInstead: 'Add your listing to this item',
      status: 'Status',
      statusPending: 'Pending Review',
      statusApproved: 'Approved',
      statusMerged: 'Already exists (merged)',
      statusRejected: 'Rejected',
      statusCancelled: 'Cancelled',
      rejectionReason: 'Rejection reason',
      viewItem: 'View item',
      empty: 'No requests yet',
      submitted: 'Request submitted successfully',
      cancelled: 'Request withdrawn',
      requiredFields: 'Item name and category are required',
      photos: 'Product photos',
      photosHint: 'Add up to 5 photos — they help the admin review your request faster',
      addPhotos: 'Add photos',
      uploading: 'Uploading...',
      removePhoto: 'Remove photo',
      maxPhotos: 'Maximum of 5 photos',
      uploadFailed: 'Could not upload that image',
    },

    // Dashboard
    dashboard: {
      title: 'Dashboard',
      welcome: 'Welcome back',
      welcomeBack: 'Welcome back, {name}!',
      overview: 'Overview',
      quickActions: 'Quick Actions',
      viewCabinOrders: 'Cabin Orders',
      viewCabinOrdersHint: 'Orders waiting on your quote or build',
      manageCabinCatalog: 'Cabin Catalog',
      manageCabinCatalogHint: 'Your materials, models and pricing',
      addNewListing: 'Add New Listing',
      viewPendingAssignments: 'View Pending Assignments',
      viewProjects: 'View Projects',
      recentOrders: 'Recent Orders',
      noRecentOrders: 'No recent orders',
      
      totalRevenue: 'Total Revenue',
      averageOrderValue: 'Average Order Value',
      commissionOwed: 'Commission Owed',
      totalOrders: 'Total Orders',
      deliveredOrders: 'Delivered Orders',
      projectOrders: 'Project Orders',
      fulfillmentRate: 'Fulfillment Rate',
      
      accruedCommission: 'accrued',
      invoicedCommission: 'invoiced',
      paidCommission: 'paid',
      
      revenueTrend: 'Revenue Trend',
      ordersByStatus: 'Orders by Status',
      topProducts: 'Top Products',
      topCustomers: 'Top Customers',
      reviewsRatings: 'Reviews & Ratings',
      
      last7Days: 'Last 7 Days',
      last30Days: 'Last 30 Days',
      last90Days: 'Last 90 Days',
      lastYear: 'Last Year',
      selectPeriod: 'Select period',
      
      lowStockAlert: 'Low Stock Alert',
      itemsBelowMinStock: '{count} items below minimum stock',
      
      totalCustomers: 'Total Customers',
      repeatCustomers: 'Repeat Customers',
      repeatRate: 'Repeat Rate',
      
      averageRating: 'Average Rating',
      basedOnReviews: 'Based on {count} reviews',

      // Credit Status
      creditUsageTitle: 'Credit Limit Usage',
      creditCommissionBalance: 'Outstanding Commission Balance',
      creditLimitLabel: 'Credit Limit',
      creditNoLimit: 'No limit',
      creditBlockedTitle: '⛔ New order assignment is paused',
      creditBlockedBody: 'Your outstanding commission balance ({balance} EGP) has reached your credit limit ({limit} EGP). Pay your invoice to resume assignment immediately.',
      creditNearLimit: 'You are approaching your credit limit',
      creditPayInvoice: 'Pay Invoice',

      // Verification Status
      verificationPendingTitle: '⏳ Your account is under review',
      verificationPendingBody:
        'Your products are not visible to customers until an admin approves your account. The prices and stock you add are saved, but the product shows as "Currently unavailable" on the storefront and no orders will be assigned to you.',
      verificationPendingHint:
        'Contact support to follow up or ask which documents are still needed.',
      verificationContactSupport: 'Contact Support',
      verificationListingHidden: 'Hidden from customers',

      // Reliability
      reliabilityTitle: 'Reliability Score',
      reliabilityHint: 'Affected by rejections and delivery failures; recovers with successful deliveries',
      reliabilityRejections: 'Rejections',
      reliabilityDeliveryFailures: 'Delivery failures',
    },

    // Auth
    auth: {
      login: {
        title: 'Supplier & Manufacturer Login',
        subtitle: 'Access your dashboard',
        email: 'Email',
        emailPlaceholder: 'Enter your email',
        password: 'Password',
        passwordPlaceholder: 'Enter your password',
        loginBtn: 'Login',
        loggingIn: 'Logging in...',
        noAccount: 'Accounts are created by the Montra team. To join as a supplier or cabin manufacturer, contact support.',
        loginSuccess: 'Welcome back, {name}!',
        loginError: 'Login failed',
        onlyTraders: 'This dashboard is for suppliers and cabin manufacturers only',
      },
    },

    // Listings
    listings: {
      title: 'My Listings',
      myListings: 'My Listings',
      addNew: 'Add New Listing',
      newListing: 'New Listing',
      createListing: 'Create Listing',
      creating: 'Creating...',
      editListing: 'Edit Listing',
      updateListing: 'Update Listing',
      saving: 'Saving...',
      saveChanges: 'Save Changes',
      deleteListing: 'Delete Listing',
      confirmDelete: 'Are you sure you want to delete this listing?',
      noListings: 'No listings yet',
      noListingsDescription: 'Start by adding your first product',
      createListingDescription: 'Create a listing for an existing item',
      updatePricingDescription: 'Update pricing and stock information',
      
      // Form Sections
      itemSelection: 'Item Selection',
      itemInformation: 'Item Information',
      pricingAndStock: 'Pricing & Stock',
      
      // Form Fields
      item: 'Item',
      itemRequired: 'Item *',
      selectItem: 'Select an item',
      searchItems: 'Type to search items...',
      mustSelectItem: 'You must select an item to create a listing.',
      itemName: 'Product Name',
      itemNamePlaceholder: 'Enter product name',
      description: 'Description',
      descriptionPlaceholder: 'Enter product description',
      category: 'Category',
      selectCategory: 'Select category',
      brand: 'Brand',
      
      supplierPrice: 'Supplier Price (EGP)',
      supplierPriceRequired: 'Supplier Price (EGP) *',
      supplierPriceDescription: 'The price you enter is what you receive in full — the platform adds its fee to the customer price',
      price: 'Price',
      pricePlaceholder: 'Enter price',
      
      stock: 'Stock',
      stockRequired: 'Stock *',
      stockPlaceholder: 'Enter available quantity',
      
      leadTimeDays: 'Lead Time (Days)',
      leadTimeDaysRequired: 'Lead Time (Days) *',
      leadTimeDaysPlaceholder: '7',
      
      minStock: 'Minimum Stock',
      minStockPlaceholder: 'Enter minimum stock',
      sku: 'SKU',
      skuPlaceholder: 'Enter product SKU',
      images: 'Images',
      uploadImages: 'Upload Images',
      specifications: 'Specifications',
      addSpecification: 'Add Specification',
      specKey: 'Key',
      specValue: 'Value',
      
      // Status
      status: 'Status',
      active: 'Active',
      inactive: 'Inactive',
      pendingReview: 'Under review',
      outOfStock: 'Out of Stock',
      lowStock: 'Low Stock',

      // Price deviation guard
      priceGuardReviewTitle: 'Listing held for review',
      priceGuardReviewMessage: 'Your price is far from the market price for this item — the team will review it before it goes live.',
      priceGuardWarnMessage: 'Heads up: your price is about {pct}% from the market median. Make sure it is correct.',
      priceHistory: 'Price change history',
      priceHistoryEmpty: 'No recorded changes',
      priceHistoryOld: 'Old price',
      priceHistoryNew: 'New price',
      priceHistoryDeviation: 'Deviation',
      priceHistorySource: 'Source',
      // Excel import preview
      importPreviewTitle: 'Review price file before applying',
      importPreviewSubtitle: 'Check the flagged rows before applying changes',
      importPreviewConfirm: 'Apply import',
      importPreviewCancel: 'Cancel',
      importColCurrent: 'Current price',
      importColNew: 'New price',
      importColVerdict: 'Verdict',
      importVerdictOk: 'OK',
      importVerdictWarn: 'High deviation',
      importVerdictReview: 'Will be held',
      importVerdictError: 'Error',
      importSummaryFlagged: 'row(s) will be held for review due to price deviation',
      importNothingToApply: 'No valid rows to import',
      importCompleted: 'Import completed',
      importFlaggedNote: '{n} held for review',

      // Actions & Messages
      pleaseSelectItem: 'Please select an item',
      failedToLoadItems: 'Failed to load available items',
      failedToLoadListing: 'Failed to load listing',
      listingCreated: 'Listing created successfully',
      listingUpdated: 'Listing updated successfully',
      listingDeleted: 'Listing deleted',
      failedToCreateListing: 'Failed to create listing',
      failedToUpdateListing: 'Failed to update listing',
      
      // Stats
      totalListings: 'Total Listings',
      activeListings: 'Active Listings',
      inactiveListings: 'Inactive Listings',
      lowStockItems: 'Low Stock Items',
    },

    // Projects
    projects: {
      title: 'Projects',
      myProjects: 'My Projects',
      availableProjects: 'Available Projects',
      projectDetails: 'Project Details',
      submitOffer: 'Submit Offer',
      editOffer: 'Edit Offer',
      viewOffer: 'View Offer',
      myOffer: 'My Offer',
      
      offerPrice: 'Offer Price',
      offerPricePlaceholder: 'Enter total offer price',
      deliveryTime: 'Delivery Time',
      deliveryTimePlaceholder: 'Enter number of days',
      days: 'days',
      notes: 'Notes',
      notesPlaceholder: 'Add any notes or additional details',
      itemPrices: 'Item Prices',
      itemName: 'Item Name',
      quantity: 'Quantity',
      unitPrice: 'Unit Price',
      totalPrice: 'Total Price',
      
      status: {
        pending: 'Pending Review',
        quoted: 'Quoted',
        accepted: 'Accepted',
        rejected: 'Rejected',
        inProgress: 'In Progress',
        completed: 'Completed',
        cancelled: 'Cancelled',
        draft: 'Draft',
        pendingQuotes: 'Pending Quotes',
        ordered: 'Ordered',
      },
      
      offerSubmitted: 'Offer submitted successfully',
      offerUpdated: 'Offer updated successfully',
      offerAccepted: 'Your offer was accepted!',
      offerRejected: 'Your offer was rejected',
      noProjects: 'No available projects',
      noProjectsDescription: 'You will be notified when new projects are available',
      notFound: 'Project not found',
      
      projectName: 'Project Name',
      projectDescription: 'Project Description',
      deliveryAddress: 'Delivery Address',
      expectedDelivery: 'Expected Delivery',
      customerName: 'Customer Name',
      createdAt: 'Created At',
      offersCount: '{count} offers',
      myOfferStatus: 'My Offer Status',
      
      buildings: 'Buildings',
      buildingsCount: 'Number of Buildings',
      floors: 'Floors',
      floorsPerBuilding: 'Per Building',
      elevators: 'Elevators',
      elevatorsCount: 'Total Elevators',
      totalElevators: 'Total Elevators',
      offers: 'Offers',
      offersSubmitted: 'Offers Submitted',
      
      customerInfo: 'Customer Information',
      name: 'Name',
      email: 'Email',
      phone: 'Phone',
      
      orderInfo: 'Order Information',
      orderNumber: 'Order Number',
      orderStatus: 'Order Status',
      orderTotal: 'Total',
      itemsCount: 'Number of Items',
      viewDetails: 'View Details',
      
      platformCommission: 'Platform Commission',
      commissionRate: 'Commission Rate',
      commissionAccrued: 'Commission Accrued',
      accrued: 'Accrued',
      
      deliveryStatus: 'Delivery Status',
      shipped: 'Shipped',
      delivered: 'Delivered',
      deliveryFailed: 'Delivery Failed',
      failureReason: 'Reason',
      
      bomItems: 'Bill of Materials (BOM)',
      bomItemsCount: '{count} items',
      productRole: 'Product Role',
      category: 'Category',
      code: 'Code',
      requiredQuantity: 'Required Quantity',
      
      specifications: 'Elevator Technical Specifications',
      elevator: 'Elevator',
      capacity: 'Capacity',
      speed: 'Speed',
      stops: 'Stops',
      doorType: 'Door Type',
      machineType: 'Machine Type',
      controlType: 'Control Type',
      cabinType: 'Cabin Type',
      driveType: 'Drive Type',
      
      back: 'Back',
      refresh: 'Refresh',
      export: 'Export',
      
      // Additional keys for projects list
      totalProjects: 'Total Projects',
      projectValue: 'Value',
      draft: 'Draft',
      inProgress: 'In Progress',
      pending: 'Pending',
      quotesSubmitted: 'Quotes Submitted',
      readyToOrder: 'Ready to Order',
      active: 'Active',
      inactive: 'Inactive',
      highestValue: 'Highest Value',
      searchProjects: 'Search projects...',
      customer: 'Customer',
      date: 'Date',
      value: 'Value',
      bomList: 'Bill of Materials (BOM)',
      product: 'product',
      technicalSpecs: 'Elevator Technical Specifications',
      perBuilding: 'Per Building',
      itemCount: 'Item Count',
      reason: 'Reason',
      projectOrder: 'Project Order',
      
      // Project Order Details
      projectOrderDetails: 'Project Order Details',
      projectOrderNumber: 'Project Order',
      orderCreated: 'Created',
      progressStepper: 'Order Progress',
      financialSummary: 'Financial Summary',
      supplierDues: 'Supplier Amount',
      amountTransferred: 'Amount transferred to you',
      totalMargin: 'Total Margin',
      shippingCostLabel: 'Shipping Cost',
      deliveryExpenses: 'Delivery Expenses',
      orderTotalLabel: 'Order Total',
      customerPrice: 'Price for Customer',
      trackingHistory: 'Tracking Log',
      shippedOn: 'Shipped',
      deliveredOn: 'Delivered',
      deliveryFailedOn: 'Delivery Failed',
      customerData: 'Customer Information',
      customerInformation: 'Customer Details',
      phoneNumber: 'Phone Number',
      emailAddress: 'Email Address',
      deliveryAddressLabel: 'Delivery Address',
      openMaps: 'Open in Maps',
      customerNotesLabel: 'Customer Notes',
      paymentMethodLabel: 'Payment Method',
      cashOnDelivery: 'Cash on Delivery',
      electronicPayment: 'Electronic Payment',
      productDetailsLabel: 'Product Details',
      productsCount: 'Number of Products',
      productName: 'Product',
      quantityLabel: 'Quantity',
      supplierPriceUnit: 'Supplier Price (Per Unit)',
      sellingPriceUnit: 'Selling Price (Per Unit)',
      totalAmount: 'Total',
      quickActionsLabel: 'Quick Actions',
      printInvoiceBtn: 'Print Invoice',
      deliveryNoteBtn: 'Delivery Note',
      updateStatusBtn: 'Update Status to',
      reportFailureBtn: 'Report Delivery Failure',
      updateStatusTitle: 'Update Order Status',
      statusChangeConfirm: 'Order status will be changed to',
      confirmUpdateBtn: 'Confirm Update',
      statusUpdated: 'Status updated successfully',
      statusUpdateError: 'Failed to update status',
      reportFailureTitle: 'Report Delivery Failure',
      reportFailureDesc: 'Please explain why the order could not be delivered',
      mainReasonLabel: 'Main Reason',
      selectFailureReason: 'Select rejection/failure reason',
      additionalNotesLabel: 'Additional Notes',
      writeMoreDetails: 'Write more details...',
      confirmFailureBtn: 'Confirm Failure',
      failureReportSuccess: 'Delivery failure reported',
      failureReportError: 'Operation failed',
      printInvoiceError: 'Failed to print invoice',
      printDeliveryNoteError: 'Failed to print delivery note',
      loadingOrderData: 'Loading data...',
      loadOrderError: 'Failed to load order details',
      notAvailable: 'Not available',
      skuLabel: 'SKU',
    },

    // Orders
    orders: {
      title: 'Orders',
      myOrders: 'My Orders',
      orderDetails: 'Order Details',
      orderNumber: 'Order Number',
      orderDate: 'Order Date',
      orderTotal: 'Order Total',
      orderStatus: 'Order Status',
      customerName: 'Customer Name',
      shippingAddress: 'Shipping Address',
      paymentMethod: 'Payment Method',
      paymentStatus: 'Payment Status',
      orderHistory: 'Order History',
      assignmentHistory: 'Assignment History',
      
      status: {
        pending: 'Pending',
        confirmed: 'Confirmed',
        processing: 'Processing',
        assigned: 'Assigned',
        deliveryFailed: 'Delivery failed',
        reScheduled: 'Rescheduled',
        cashReceived: 'Cash received',
        shipped: 'Shipped',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
        returned: 'Returned',
        accepted: 'Accepted',
        rejected: 'Rejected',
        timeout: 'Timeout',
      },
      
      confirmOrder: 'Confirm Order',
      markAsShipped: 'Mark as Shipped',
      markAsDelivered: 'Mark as Delivered',
      cancelOrder: 'Cancel Order',
      viewInvoice: 'View Invoice',
      printInvoice: 'Print Invoice',
      contactCustomer: 'Contact Customer',
      
      orderConfirmed: 'Order confirmed',
      orderShipped: 'Order marked as shipped',
      orderDelivered: 'Order marked as delivered',
      orderCancelled: 'Order cancelled',
      confirmCancel: 'Are you sure you want to cancel this order?',
      
      allOrders: 'All Orders',
      pendingOrders: 'Pending Orders',
      activeOrders: 'Active Orders',
      completedOrders: 'Completed Orders',
      
      noOrders: 'No orders',
      noOrdersDescription: 'Your orders will appear here',
      noAssignmentsHistory: 'No assignment history',
      
      orderItems: 'Order Items',
      itemName: 'Item Name',
      quantity: 'Quantity',
      price: 'Price',
      subtotal: 'Subtotal',
      shipping: 'Shipping',
      total: 'Total',
      
      assignedAt: 'Assigned At',
      respondedAt: 'Responded At',
      timeoutWas: 'Timeout Was',
      attempt: 'Attempt',
      score: 'Score',
      all: 'All',
      
      // Sub Order Details
      subOrderDetails: 'Sub Order Details',
      financialSummary: 'Financial Summary',
      supplierAmount: 'Supplier Amount',
      supplierAmountDesc: 'Amount transferred to you',
      platformCommission: 'Platform Commission',
      totalMargin: 'Total Margin',
      shippingCost: 'Shipping Cost',
      deliveryCost: 'Delivery Cost',
      orderTotalForCustomer: 'Order Total',
      priceForCustomer: 'Price for Customer',
      trackingLog: 'Tracking Log',
      
      // Customer Info
      customerInfo: 'Customer Information',
      customerDetails: 'Customer Details',
      deliveryAddress: 'Delivery Address',
      openInMaps: 'Open in Maps',
      customerNotes: 'Customer Notes',
      clickToCall: 'Click to call',
      clickToEmail: 'Click to email',
      
      // Actions
      quickActions: 'Quick Actions',
      deliveryNote: 'Delivery Note',
      updateStatusTo: 'Update Status to',
      reportDeliveryFailure: 'Report Delivery Failure',
      
      // Status Update Dialog
      updateOrderStatus: 'Update Order Status',
      statusWillChange: 'Order status will be changed to',
      confirmUpdate: 'Confirm Update',
      statusUpdatedSuccess: 'Status updated successfully',
      statusUpdateFailed: 'Failed to update status',
      areSure: 'Are you sure you want to proceed?',
      
      // Delivery Failure
      reportFailure: 'Report Delivery Failure',
      failureReasonPrompt: 'Please explain why the order could not be delivered',
      mainReason: 'Main Reason',
      selectReason: 'Select rejection/failure reason',
      additionalNotes: 'Additional Notes',
      writeDetails: 'Write more details...',
      confirmFailure: 'Confirm Failure',
      failureReported: 'Delivery failure reported',
      operationFailed: 'Operation failed',
      
      // Failure Reasons
      customerUnreachable: 'Customer Unreachable',
      customerRefused: 'Customer Refused',
      wrongAddress: 'Wrong Address',
      damagedItems: 'Damaged Items',
      otherReason: 'Other Reason',
      
      // Items Table
      productDetails: 'Product Details',
      product: 'Product',
      supplierPricePerUnit: 'Supplier Price (Per Unit)',
      sellingPricePerUnit: 'Selling Price (Per Unit)',
      itemsCount: 'Number of Items',
      
      // Progress
      loadingData: 'Loading data...',
      processing: 'Processing...',
      createdOn: 'Created',
    },

    // Analytics
    analytics: {
      title: 'Analytics',
      overview: 'Overview',
      salesAnalytics: 'Sales Analytics',
      productAnalytics: 'Product Analytics',
      customerAnalytics: 'Customer Analytics',
      
      revenue: 'Revenue',
      orders: 'Orders',
      customers: 'Customers',
      averageOrderValue: 'Average Order Value',
      conversionRate: 'Conversion Rate',
      
      revenueOverTime: 'Revenue Over Time',
      ordersByStatus: 'Orders by Status',
      topSellingProducts: 'Top Selling Products',
      salesByCategory: 'Sales by Category',
      customerGrowth: 'Customer Growth',
      
      today: 'Today',
      yesterday: 'Yesterday',
      last7Days: 'Last 7 Days',
      last30Days: 'Last 30 Days',
      last90Days: 'Last 90 Days',
      thisMonth: 'This Month',
      lastMonth: 'Last Month',
      thisYear: 'This Year',
      custom: 'Custom',
      
      exportData: 'Export Data',
      exportCSV: 'Export CSV',
      exportPDF: 'Export PDF',
      exportExcel: 'Export Excel',
    },

    // Balance & Payouts
    balance: {
      title: 'Balance',
      positionTitle: 'Your account with the platform',
      positionOwedToPlatform: 'You owe the platform',
      positionOwedToPlatformHint: 'Settled by the monthly invoice — transfer the amount and the admin confirms payment.',
      positionOwedToYou: 'The platform owes you',
      positionOwedToYouHint: 'It will be transferred to you, and the admin records the transfer here.',
      positionSettled: 'Your account is settled — nothing due',
      unpaidInvoices: 'Unpaid invoices',
      invoiceNumber: 'Invoice #',
      dueDate: 'Due date',
      amount: 'Amount',
      invoiceIssued: 'Due',
      invoiceOverdue: 'Overdue',
      ledgerTitle: 'Account activity',
      ledgerEmpty: 'No activity yet',
      ledgerBalanceAfter: 'Balance after',
      entryAccrued: 'Commission on a delivered order',
      entryPaid: 'Payment to the platform',
      entryDepositPayable: 'Deposit held for you by the platform',
      entryPayout: 'Transfer from the platform to you',
      entryReversed: 'Commission reversed (return)',
      entryWaived: 'Commission waived',
      waivedCommission: 'Waived commission',
      orderType: 'Order type',
      currentBalance: 'Current Balance',
      availableBalance: 'Available Balance',
      pendingBalance: 'Pending Balance',
      totalEarnings: 'Total Earnings',
      
      commissionOwed: 'Commission Owed',
      accruedCommission: 'Accrued Commission',
      invoicedCommission: 'Invoiced Commission',
      paidCommission: 'Paid Commission',
      
      payouts: 'Payouts',
      requestPayout: 'Request Payout',
      payoutHistory: 'Payout History',
      payoutAmount: 'Payout Amount',
      payoutMethod: 'Payout Method',
      payoutStatus: 'Payout Status',
      
      status: {
        pending: 'Pending',
        processing: 'Processing',
        assigned: 'Assigned',
        deliveryFailed: 'Delivery failed',
        reScheduled: 'Rescheduled',
        cashReceived: 'Cash received',
        completed: 'Completed',
        failed: 'Failed',
        cancelled: 'Cancelled',
      },
      
      payoutRequested: 'Payout requested successfully',
      minimumPayout: 'Minimum payout: {amount} EGP',
      insufficientBalance: 'Insufficient balance',
      
      bankDetails: 'Bank Details',
      bankName: 'Bank Name',
      accountNumber: 'Account Number',
      accountHolder: 'Account Holder',
      iban: 'IBAN',
      updateBankDetails: 'Update Bank Details',
    },

    // Settings
    settings: {
      title: 'Settings',
      profile: 'Profile',
      company: 'Company Information',
      companyDescription: 'Company Description',
      bankDetails: 'Bank Details',
      notifications: 'Notifications',
      security: 'Security',
      
      // Profile
      name: 'Name',
      email: 'Email',
      phone: 'Phone',
      avatar: 'Avatar',
      uploadAvatar: 'Upload Avatar',
      
      // Company
      companyName: 'Company Name',
      companyLogo: 'Company Logo',
      uploadLogo: 'Upload logo (PNG, JPG - Max 5MB)',
      commercialRecord: 'Commercial Record',
      taxId: 'Tax ID',
      address: 'Address',
      city: 'City',
      governorate: 'Governorate',
      pickupLocation: 'Pickup Location',
      selectPickupLocation: 'Select pickup location',
      
      // Notifications
      emailNotifications: 'Email Notifications',
      smsNotifications: 'SMS Notifications',
      orderNotifications: 'Order Notifications',
      projectNotifications: 'Project Notifications',
      paymentNotifications: 'Payment Notifications',
      
      // Security
      changePassword: 'Change Password',
      currentPassword: 'Current Password',
      newPassword: 'New Password',
      confirmPassword: 'Confirm Password',
      twoFactorAuth: 'Two-Factor Authentication',
      enable2FA: 'Enable 2FA',
      
      // Messages
      profileUpdated: 'Profile updated',
      companyUpdated: 'Company information updated',
      passwordChanged: 'Password changed',
      settingsSaved: 'Settings saved',
      
      // Descriptions
      profileDescription: 'Update your personal account information',
      companyInfoDescription: 'Manage your company information and business details',
      securityDescription: 'Update your password',
    },

    // Support
    support: {
      title: 'Support',
      myTickets: 'My Tickets',
      createTicket: 'Create Ticket',
      ticketDetails: 'Ticket Details',
      backToTickets: 'Back to Tickets',
      searchPlaceholder: 'Search tickets...',
      
      subject: 'Subject',
      subjectPlaceholder: 'Enter ticket subject',
      message: 'Message',
      messagePlaceholder: 'Describe your issue in detail',
      category: 'Category',
      categoryPlaceholder: 'Select category (optional)',
      priority: 'Priority',
      attachments: 'Attachments',
      createdAt: 'Created',
      lastUpdated: 'Last updated',
      creating: 'Creating...',
      
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      urgent: 'Urgent',
      
      status: {
        open: 'Open',
        inProgress: 'In Progress',
        resolved: 'Resolved',
        closed: 'Closed',
      },
      
      ticketCreated: 'Ticket created successfully',
      ticketUpdated: 'Ticket updated',
      replyAdded: 'Reply added',
      createTicketError: 'Failed to create ticket',
      
      noTickets: 'No tickets',
      noTicketsDescription: 'Your support tickets will appear here',
      
      reply: 'Reply',
      closeTicket: 'Close Ticket',
      reopenTicket: 'Reopen Ticket',
    },

    // Returns
    returns: {
      title: 'Returns',
      myReturns: 'My Returns',
      returnDetails: 'Return Details',
      returnRequest: 'Return Request',
      manageReturns: 'Manage return and exchange requests',
      
      // Stats
      totalReturns: 'Total Returns',
      newRequests: 'New Requests',
      completed: 'Completed',
      
      // List
      returnsList: 'Returns List',
      allStatuses: 'All Statuses',
      splitOrder: 'Part of split order',
      requestDate: 'Request Date',
      viewDetails: 'View Details',
      loadError: 'Failed to load returns',
      
      // Status
      status: {
        pending: 'Pending Review',
        approved: 'Approved',
        rejected: 'Rejected',
        received: 'Received',
        refunded: 'Refunded',
      },
      
      // Details
      returnStatus: 'Return Status',
      customerInfo: 'Customer Information',
      returnReason: 'Return Reason',
      returnType: 'Return Type',
      returnItems: 'Items to Return',
      manageReturn: 'Manage Return',
      backToReturns: 'Back to Returns',
      
      // Actions
      approveReturn: 'Approve Return',
      rejectReturn: 'Reject Return',
      markAsReceived: 'Mark as Received',
      processRefund: 'Process Refund',
      startProcessing: 'Start Processing',
      completeReturn: 'Complete Return',
      approve: 'Approve',
      reject: 'Reject',
      
      // Messages
      returnApproved: 'Return approved',
      returnRejected: 'Return rejected',
      returnReceived: 'Return marked as received',
      refundProcessed: 'Refund processed',
      statusUpdated: 'Return status updated to {status}',
      cannotUpdate: 'Cannot update completed or cancelled return status',
      updateError: 'Failed to update return status',
      processing: 'Processing...',
      
      // Details
      orderNumber: 'Order Number',
      returnDate: 'Return Date',
      refundAmount: 'Refund Amount',
      requestedAt: 'Requested At',
      reviewedAt: 'Reviewed At',
      completedAt: 'Completed At',
      shippingError: 'Shipping Error',
      exchange: 'Exchange',
      return: 'Return',
      quantity: 'Quantity',
      exchangeItem: 'Exchange Item',
      notes: 'Notes (optional)',
      addNotes: 'Add notes for the return...',
      splitOrderInfo: 'This return is part of a larger return request that was split by suppliers. You only see the part related to your products.',
      splitOrderTitle: 'Split Return Request',
      viewOrder: 'View Order',
      viewSubOrder: 'View Sub Order',
      
      // Empty State
      noReturns: 'No returns',
      noReturnsDescription: 'Return requests will appear here',
    },
  },
};
