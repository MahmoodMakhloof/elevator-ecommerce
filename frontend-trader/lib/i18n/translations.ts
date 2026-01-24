// Translation dictionaries for Arabic and English - Trader Dashboard
export type Locale = 'ar' | 'en';

interface TranslationStructure {
  common: Record<string, string>;
  nav: Record<string, string>;
  dashboard: Record<string, any>;
  auth: Record<string, any>;
  listings: Record<string, any>;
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
    },

    // Navigation
    nav: {
      dashboard: 'لوحة التحكم',
      analytics: 'التحليلات',
      listings: 'منتجاتي',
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

    // Dashboard
    dashboard: {
      title: 'لوحة التحكم',
      welcome: 'مرحباً بعودتك',
      welcomeBack: 'مرحباً بعودتك، {name}!',
      overview: 'نظرة عامة',
      quickActions: 'إجراءات سريعة',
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
    },

    // Auth
    auth: {
      login: {
        title: 'تسجيل دخول المورد',
        subtitle: 'ادخل إلى لوحة التحكم الخاصة بك',
        email: 'البريد الإلكتروني',
        emailPlaceholder: 'أدخل بريدك الإلكتروني',
        password: 'كلمة المرور',
        passwordPlaceholder: 'أدخل كلمة المرور',
        loginBtn: 'تسجيل الدخول',
        loggingIn: 'جاري تسجيل الدخول...',
        noAccount: 'ليس لديك حساب؟',
        registerLink: 'سجل كمورد',
        loginSuccess: 'مرحباً بعودتك، {name}!',
        loginError: 'فشل تسجيل الدخول',
        onlyTraders: 'الموردون فقط يمكنهم الوصول لهذه اللوحة',
      },
      register: {
        title: 'التسجيل كمورد',
        subtitle: 'انضم إلى منصتنا وابدأ البيع',
        name: 'الاسم',
        namePlaceholder: 'أدخل اسمك الكامل',
        email: 'البريد الإلكتروني',
        emailPlaceholder: 'أدخل بريدك الإلكتروني',
        password: 'كلمة المرور',
        passwordPlaceholder: 'أدخل كلمة المرور',
        phone: 'رقم الهاتف',
        phonePlaceholder: 'أدخل رقم هاتفك',
        companyName: 'اسم الشركة',
        companyNamePlaceholder: 'أدخل اسم شركتك',
        description: 'وصف الشركة',
        descriptionPlaceholder: 'أدخل وصف شركتك (اختياري)',
        commercialRecord: 'السجل التجاري',
        commercialRecordPlaceholder: 'رقم السجل التجاري (اختياري)',
        taxId: 'الرقم الضريبي',
        taxIdPlaceholder: 'الرقم الضريبي (اختياري)',
        address: 'العنوان',
        addressPlaceholder: 'أدخل عنوان الشركة (اختياري)',
        city: 'المدينة',
        cityPlaceholder: 'اختر المدينة (اختياري)',
        governorate: 'المحافظة',
        governoratePlaceholder: 'اختر المحافظة (اختياري)',
        registerBtn: 'إنشاء حساب',
        registering: 'جاري إنشاء الحساب...',
        haveAccount: 'لديك حساب؟',
        loginLink: 'سجل دخول',
        registerSuccess: 'تم إنشاء الحساب بنجاح',
        registerError: 'فشل إنشاء الحساب',
      },
    },

    // Listings
    listings: {
      title: 'منتجاتي',
      myListings: 'منتجاتي',
      addNew: 'إضافة منتج جديد',
      createListing: 'إنشاء منتج',
      editListing: 'تعديل المنتج',
      deleteListing: 'حذف المنتج',
      confirmDelete: 'هل أنت متأكد من حذف هذا المنتج؟',
      noListings: 'لا توجد منتجات بعد',
      noListingsDescription: 'ابدأ بإضافة منتجك الأول',
      
      // Form Fields
      itemName: 'اسم المنتج',
      itemNamePlaceholder: 'أدخل اسم المنتج',
      description: 'الوصف',
      descriptionPlaceholder: 'أدخل وصف المنتج',
      category: 'الفئة',
      selectCategory: 'اختر الفئة',
      price: 'السعر',
      pricePlaceholder: 'أدخل السعر',
      stock: 'المخزون',
      stockPlaceholder: 'أدخل الكمية المتاحة',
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
      active: 'نشط',
      inactive: 'غير نشط',
      outOfStock: 'نفذ من المخزون',
      lowStock: 'مخزون منخفض',
      
      // Actions
      listingCreated: 'تم إنشاء المنتج بنجاح',
      listingUpdated: 'تم تحديث المنتج بنجاح',
      listingDeleted: 'تم حذف المنتج',
      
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
      },
      
      // Messages
      offerSubmitted: 'تم تقديم العرض بنجاح',
      offerUpdated: 'تم تحديث العرض بنجاح',
      offerAccepted: 'تم قبول عرضك!',
      offerRejected: 'تم رفض عرضك',
      noProjects: 'لا توجد مشاريع متاحة',
      noProjectsDescription: 'سيتم إشعارك عند توفر مشاريع جديدة',
      
      // Details
      projectName: 'اسم المشروع',
      projectDescription: 'وصف المشروع',
      deliveryAddress: 'عنوان التسليم',
      expectedDelivery: 'التسليم المتوقع',
      customerName: 'اسم العميل',
      createdAt: 'تاريخ الإنشاء',
      offersCount: '{count} عرض',
      myOfferStatus: 'حالة عرضي',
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
      
      // Status
      status: {
        pending: 'قيد الانتظار',
        confirmed: 'مؤكد',
        processing: 'قيد المعالجة',
        shipped: 'تم الشحن',
        delivered: 'تم التسليم',
        cancelled: 'ملغي',
        returned: 'مرتجع',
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
      
      // Items
      orderItems: 'منتجات الطلب',
      itemName: 'اسم المنتج',
      quantity: 'الكمية',
      price: 'السعر',
      subtotal: 'المجموع الفرعي',
      shipping: 'الشحن',
      total: 'الإجمالي',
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
      companyDescription: 'وصف الشركة',
      companyLogo: 'شعار الشركة',
      uploadLogo: 'رفع الشعار',
      commercialRecord: 'السجل التجاري',
      taxId: 'الرقم الضريبي',
      address: 'العنوان',
      city: 'المدينة',
      governorate: 'المحافظة',
      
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
    },

    // Support
    support: {
      title: 'الدعم',
      myTickets: 'تذاكري',
      createTicket: 'إنشاء تذكرة',
      ticketDetails: 'تفاصيل التذكرة',
      
      // Form
      subject: 'الموضوع',
      subjectPlaceholder: 'أدخل موضوع التذكرة',
      message: 'الرسالة',
      messagePlaceholder: 'اشرح مشكلتك بالتفصيل',
      priority: 'الأولوية',
      attachments: 'المرفقات',
      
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
      
      // Status
      status: {
        pending: 'قيد المراجعة',
        approved: 'موافق عليه',
        rejected: 'مرفوض',
        received: 'تم الاستلام',
        refunded: 'تم الاسترداد',
      },
      
      // Actions
      approveReturn: 'الموافقة على الإرجاع',
      rejectReturn: 'رفض الإرجاع',
      markAsReceived: 'تحديد كمستلم',
      processRefund: 'معالجة الاسترداد',
      
      // Messages
      returnApproved: 'تم الموافقة على الإرجاع',
      returnRejected: 'تم رفض الإرجاع',
      returnReceived: 'تم تحديد الإرجاع كمستلم',
      refundProcessed: 'تم معالجة الاسترداد',
      
      // Details
      orderNumber: 'رقم الطلب',
      returnReason: 'سبب الإرجاع',
      returnDate: 'تاريخ الإرجاع',
      refundAmount: 'مبلغ الاسترداد',
      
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
    },

    // Navigation
    nav: {
      dashboard: 'Dashboard',
      analytics: 'Analytics',
      listings: 'My Listings',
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

    // Dashboard
    dashboard: {
      title: 'Dashboard',
      welcome: 'Welcome back',
      welcomeBack: 'Welcome back, {name}!',
      overview: 'Overview',
      quickActions: 'Quick Actions',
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
    },

    // Auth
    auth: {
      login: {
        title: 'Trader Login',
        subtitle: 'Access your trader dashboard',
        email: 'Email',
        emailPlaceholder: 'Enter your email',
        password: 'Password',
        passwordPlaceholder: 'Enter your password',
        loginBtn: 'Login',
        loggingIn: 'Logging in...',
        noAccount: "Don't have an account?",
        registerLink: 'Register as Trader',
        loginSuccess: 'Welcome back, {name}!',
        loginError: 'Login failed',
        onlyTraders: 'Only traders can access this dashboard',
      },
      register: {
        title: 'Register as Trader',
        subtitle: 'Join our platform and start selling',
        name: 'Name',
        namePlaceholder: 'Enter your full name',
        email: 'Email',
        emailPlaceholder: 'Enter your email',
        password: 'Password',
        passwordPlaceholder: 'Enter your password',
        phone: 'Phone',
        phonePlaceholder: 'Enter your phone number',
        companyName: 'Company Name',
        companyNamePlaceholder: 'Enter your company name',
        description: 'Company Description',
        descriptionPlaceholder: 'Enter company description (optional)',
        commercialRecord: 'Commercial Record',
        commercialRecordPlaceholder: 'Commercial record number (optional)',
        taxId: 'Tax ID',
        taxIdPlaceholder: 'Tax ID (optional)',
        address: 'Address',
        addressPlaceholder: 'Enter company address (optional)',
        city: 'City',
        cityPlaceholder: 'Select city (optional)',
        governorate: 'Governorate',
        governoratePlaceholder: 'Select governorate (optional)',
        registerBtn: 'Create Account',
        registering: 'Creating account...',
        haveAccount: 'Have an account?',
        loginLink: 'Login',
        registerSuccess: 'Account created successfully',
        registerError: 'Registration failed',
      },
    },

    // Listings
    listings: {
      title: 'My Listings',
      myListings: 'My Listings',
      addNew: 'Add New Listing',
      createListing: 'Create Listing',
      editListing: 'Edit Listing',
      deleteListing: 'Delete Listing',
      confirmDelete: 'Are you sure you want to delete this listing?',
      noListings: 'No listings yet',
      noListingsDescription: 'Start by adding your first product',
      
      itemName: 'Product Name',
      itemNamePlaceholder: 'Enter product name',
      description: 'Description',
      descriptionPlaceholder: 'Enter product description',
      category: 'Category',
      selectCategory: 'Select category',
      price: 'Price',
      pricePlaceholder: 'Enter price',
      stock: 'Stock',
      stockPlaceholder: 'Enter available quantity',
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
      
      active: 'Active',
      inactive: 'Inactive',
      outOfStock: 'Out of Stock',
      lowStock: 'Low Stock',
      
      listingCreated: 'Listing created successfully',
      listingUpdated: 'Listing updated successfully',
      listingDeleted: 'Listing deleted',
      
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
      },
      
      offerSubmitted: 'Offer submitted successfully',
      offerUpdated: 'Offer updated successfully',
      offerAccepted: 'Your offer was accepted!',
      offerRejected: 'Your offer was rejected',
      noProjects: 'No available projects',
      noProjectsDescription: 'You will be notified when new projects are available',
      
      projectName: 'Project Name',
      projectDescription: 'Project Description',
      deliveryAddress: 'Delivery Address',
      expectedDelivery: 'Expected Delivery',
      customerName: 'Customer Name',
      createdAt: 'Created At',
      offersCount: '{count} offers',
      myOfferStatus: 'My Offer Status',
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
      
      status: {
        pending: 'Pending',
        confirmed: 'Confirmed',
        processing: 'Processing',
        shipped: 'Shipped',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
        returned: 'Returned',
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
      
      orderItems: 'Order Items',
      itemName: 'Item Name',
      quantity: 'Quantity',
      price: 'Price',
      subtotal: 'Subtotal',
      shipping: 'Shipping',
      total: 'Total',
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
      bankDetails: 'Bank Details',
      notifications: 'Notifications',
      security: 'Security',
      
      name: 'Name',
      email: 'Email',
      phone: 'Phone',
      avatar: 'Avatar',
      uploadAvatar: 'Upload Avatar',
      
      companyName: 'Company Name',
      companyDescription: 'Company Description',
      companyLogo: 'Company Logo',
      uploadLogo: 'Upload Logo',
      commercialRecord: 'Commercial Record',
      taxId: 'Tax ID',
      address: 'Address',
      city: 'City',
      governorate: 'Governorate',
      
      emailNotifications: 'Email Notifications',
      smsNotifications: 'SMS Notifications',
      orderNotifications: 'Order Notifications',
      projectNotifications: 'Project Notifications',
      paymentNotifications: 'Payment Notifications',
      
      changePassword: 'Change Password',
      currentPassword: 'Current Password',
      newPassword: 'New Password',
      confirmPassword: 'Confirm Password',
      twoFactorAuth: 'Two-Factor Authentication',
      enable2FA: 'Enable 2FA',
      
      profileUpdated: 'Profile updated',
      companyUpdated: 'Company information updated',
      passwordChanged: 'Password changed',
      settingsSaved: 'Settings saved',
    },

    // Support
    support: {
      title: 'Support',
      myTickets: 'My Tickets',
      createTicket: 'Create Ticket',
      ticketDetails: 'Ticket Details',
      
      subject: 'Subject',
      subjectPlaceholder: 'Enter ticket subject',
      message: 'Message',
      messagePlaceholder: 'Describe your issue in detail',
      priority: 'Priority',
      attachments: 'Attachments',
      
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
      
      status: {
        pending: 'Pending Review',
        approved: 'Approved',
        rejected: 'Rejected',
        received: 'Received',
        refunded: 'Refunded',
      },
      
      approveReturn: 'Approve Return',
      rejectReturn: 'Reject Return',
      markAsReceived: 'Mark as Received',
      processRefund: 'Process Refund',
      
      returnApproved: 'Return approved',
      returnRejected: 'Return rejected',
      returnReceived: 'Return marked as received',
      refundProcessed: 'Refund processed',
      
      orderNumber: 'Order Number',
      returnReason: 'Return Reason',
      returnDate: 'Return Date',
      refundAmount: 'Refund Amount',
      
      noReturns: 'No returns',
      noReturnsDescription: 'Return requests will appear here',
    },
  },
};
