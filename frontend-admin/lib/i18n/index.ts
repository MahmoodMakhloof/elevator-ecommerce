/** Arabic labels for API values. Translate display text, never request values. */
// v2 premium rule 6: Latin digits (0–9) everywhere, Arabic month and day names.
export const ADMIN_LOCALE = "ar-EG-u-nu-latn";
export const ADMIN_DIRECTION = "rtl";

const labels: Record<string, string> = {
  // AnalyticsSurface (docs/ANALYTICS.md)
  CUSTOMER_APP: "تطبيق العملاء",
  BUSINESS_APP: "تطبيق الأعمال",
  WEB_CLIENT: "موقع العملاء",
  WEB_TRADER: "بوابة التاجر",
  WEB_ADMIN: "لوحة الإدارة",
  SERVER: "الخادم",
  EGP: "ج.م", USD: "دولار أمريكي", EUR: "يورو", SAR: "ريال سعودي", AED: "درهم إماراتي",
  ADMIN_REVIEW: "مراجعة الإدارة", EXCEL_IMPORT: "استيراد إكسل", EXCEL: "استيراد إكسل", QUICK_EDIT: "التعديل السريع", enable: "تفعيل", disable: "إلغاء التفعيل", recategorize: "تغيير التصنيف",
  ADMIN: "مسؤول النظام", TRADER: "تاجر", CUSTOMER: "عميل",
  CABIN_MANUFACTURER: "مصنع كبائن", FINANCE: "مسؤول مالي",
  PENDING: "قيد الانتظار", CONFIRMED: "مؤكد", PROCESSING: "قيد المعالجة",
  SHIPPED: "تم الشحن", DELIVERED: "تم التسليم", CANCELLED: "ملغى",
  DELIVERY_FAILED: "تعذر التسليم", PENDING_CONFIRMATION: "بانتظار تأكيد الدفع",
  PAID: "مدفوع", FAILED: "فشل", REFUNDED: "تم رد المبلغ",
  CARD: "بطاقة بنكية", MOBILE_WALLET: "محفظة إلكترونية",
  CASH_ON_DELIVERY: "الدفع عند الاستلام", BANK_TRANSFER: "تحويل بنكي",
  MANUAL: "يدوي", INSTAPAY: "إنستاباي", DEPOSIT: "عربون والباقي عند الاستلام", WALLET: "محفظة العميل", CASH: "نقدًا",
  REQUESTED: "تم الطلب", UNDER_REVIEW: "قيد المراجعة", APPROVED: "مقبول",
  REJECTED: "مرفوض", COMPLETED: "مكتمل", EXCHANGE: "استبدال",
  REFUND_ONLY: "إرجاع واسترداد المبلغ", ACCRUED: "مستحقة", INVOICED: "تمت فوترتها",
  WAIVED: "معفى", REVERSED: "تم عكس القيد", NOT_REQUIRED: "غير مطلوب",
  PAUSED: "موقوف مؤقتاً", EXPIRED: "منتهي", UNPAID: "غير مدفوع", VOID: "ملغاة", DONE: "تمت", MISSED: "فائتة",
  RECEIPT_SUBMITTED: "تم إرسال الإيصال", SETTLED: "تمت التسوية", FORFEITED: "تمت المصادرة",
  AWAITING_REVIEW: "بانتظار مراجعة الحسابات", REFUND_DUE: "مستحق الرد", RETAINED: "محتفظ به",
  NO_FUNDS_RECEIVED: "لم يصل مبلغ", RECEIPT: "إيصال", IMAGE: "صورة",
  RECEIVED: "تم الاستلام", NORMAL: "طبيعي", WARNING: "تحذير", BLOCKED: "محظور",
  DRAFT: "مسودة", ISSUED: "صادرة", OVERDUE: "متأخرة", CREDIT: "إضافة رصيد",
  DEBIT: "خصم رصيد", CASHBACK: "استرداد نقدي", COMPENSATION: "تعويض",
  REFUND: "استرداد", TOPUP: "شحن المحفظة", PENALTY_FAILED_DELIVERY: "غرامة تعذر التسليم",
  DEPOSIT_FORFEIT: "مصادرة العربون", ADJUSTMENT: "تعديل الرصيد", REFERRAL_REWARD: "مكافأة دعوة زميل", DEAL_CONFIRM_REWARD: "مكافأة تأكيد صفقة", SERVICE_JOB_PAYOUT: "أرباح طلب فني (دفع عبر مونترا)",
  AUTO: "تلقائي", VENDOR_CLICK: "تأكيد المورد", CLIENT_ACK: "تأكيد العميل",
  ADMIN_OVERRIDE: "تأكيد الإدارة", PENDING_QUOTES: "بانتظار عروض الأسعار",
  QUOTED: "تم تقديم عروض", ORDERED: "تم الطلب", SUBMITTED: "تم الإرسال",
  AUTOMATIC: "أوتوماتيكي", SEMI_AUTOMATIC: "نصف أوتوماتيكي",
  GEARED: "بتروس", GEARLESS: "بدون تروس", PLC: "وحدة تحكم مبرمجة",
  MICROPROCESSOR: "معالج دقيق", STAINLESS: "ستانلس ستيل", WOOD: "خشب", CUSTOM: "مخصص",
  EGYPT: "مصر", TURKEY: "تركيا", CHINA: "الصين", EUROPE: "أوروبا", ITALY: "إيطاليا", OTHER: "أخرى",
  WALL: "الجدران", CEILING: "السقف", FLAT: "مبلغ ثابت",
  PASSENGER: "مصعد ركاب", BED: "مصعد أسرّة", FREIGHT: "مصعد بضائع", HOME: "مصعد منزلي",
  FLOOR: "الأرضية", COP: "لوحة الطلبات", HANDRAIL: "الهاندريل", MIRROR: "المراية",
  LIGHTING: "الإضاءة", NONE: "بدون",
  PER_SQM_WALL: "لكل م² من الجدران", PER_SQM_CEILING: "لكل م² من السقف",
  PER_SQM_FLOOR: "لكل م² من الأرضية", PER_DOOR: "لكل باب", PER_CBM: "لكل م³",
  SINGLE: "اختيار واحد", MULTI: "اختيار متعدد", ACCEPTED: "مقبول", TIMEOUT: "انتهت المهلة",
  SKIPPED: "تم التخطي", NOT_STARTED: "لم يبدأ", OFFERING: "بانتظار قبول المصنع",
  ASSIGNED: "تم الإسناد", ESCALATED: "يتطلب تدخل الإدارة",
  DOOR: "باب", MACHINE: "ماكينة", CONTROLLER: "لوحة تحكم", RAIL: "دليل حركة",
  CABLE: "كابل", ACCESSORY: "ملحق", SAFETY: "أمان", ELECTRICAL: "كهرباء", CABIN_FIXTURES: "تجهيزات الكابينة",
  PCS: "قطعة", SET: "طقم", M: "متر", KG: "كجم",
  OPEN: "مفتوح", RESOLVED: "تم الحل", CLOSED: "مغلق", ACTIVE: "نشط", INACTIVE: "غير نشط",
  PENDING_REVIEW: "بانتظار المراجعة", MERGED: "تم الدمج", PUBLISHED: "منشور", REVIEWED: "تمت المراجعة", MANUFACTURER_MANUAL: "دليل الشركة المصنعة", VERIFIED_TECHNICIAN: "فني موثّق",
  RE_SCHEDULED: "تمت إعادة الجدولة", CASH_RECEIVED: "تم استلام المبلغ",
  OUT_OF_STOCK: "نفد المخزون", LOW_STOCK: "مخزون منخفض", OK: "جيد",
  CLIENT_NOT_AVAILABLE: "العميل غير متاح", CLIENT_REFUSED: "رفض العميل الاستلام",
  PAYMENT_NOT_READY: "المبلغ غير جاهز", SITE_NOT_READY: "الموقع غير جاهز",
  SILVER: "فضي", GOLD: "ذهبي", BRONZE: "برونزي",
  ORDER_CREATED: "إنشاء طلب", ORDER_UPDATED: "تحديث طلب", ORDER_STATUS_CHANGED: "تغيير حالة الطلب",
  ORDER_CANCELLED: "إلغاء طلب", ORDER_DELETED: "حذف طلب", ITEM_CREATED: "إنشاء صنف",
  ITEM_UPDATED: "تحديث صنف", ITEM_DELETED: "حذف صنف", LISTING_CREATED: "إنشاء عرض",
  LISTING_UPDATED: "تحديث عرض", LISTING_DELETED: "حذف عرض", USER_CREATED: "إنشاء مستخدم",
  USER_UPDATED: "تحديث مستخدم", USER_DELETED: "حذف مستخدم", USER_STATUS_CHANGED: "تغيير حالة المستخدم",
  TRADER_CREATED: "إنشاء تاجر", TRADER_UPDATED: "تحديث تاجر", TRADER_DELETED: "حذف تاجر",
  TRADER_STATUS_CHANGED: "تغيير حالة التاجر", CATEGORY_CREATED: "إنشاء تصنيف",
  CATEGORY_UPDATED: "تحديث تصنيف", CATEGORY_DELETED: "حذف تصنيف",
  SUPPORT_TICKET_CREATED: "إنشاء تذكرة دعم", SUPPORT_TICKET_UPDATED: "تحديث تذكرة دعم",
  PRODUCT_LOW_STOCK: "انخفاض المخزون", PAYMENT_RECEIVED: "استلام دفعة",
  PAYMENT_PROCESSED: "معالجة دفعة", SYSTEM_ALERT: "تنبيه النظام", SYSTEM_EVENT: "حدث النظام",
  RETURN_REQUESTED: "طلب إرجاع", RETURN_STATUS_UPDATED: "تحديث حالة الإرجاع",
  ITEM_REQUEST_SUBMITTED: "طلب إضافة صنف", ITEM_REQUEST_REVIEWED: "مراجعة طلب صنف",
  PARTNER_APPLICATION_SUBMITTED: "طلب انضمام جديد",
  QUOTE_REQUEST_SUBMITTED: "طلب عرض سعر جديد", QUOTE_REQUEST_ANSWERED: "رد على عرض سعر",
  LISTING_PRICE_FLAGGED: "عرض يحتاج مراجعة السعر", LOGIN: "تسجيل الدخول", LOGOUT: "تسجيل الخروج",
  SERVICE_REQUEST_CREATED: "طلب خدمة جديد", SERVICE_REQUEST_UPDATED: "تحديث طلب خدمة",
  credit: "الائتمان", payment: "الدفع", returns: "المرتجعات", loyalty: "الولاء", notifications: "الإشعارات", security: "الأمان",
  pricing: "التسعير", assignment: "الإسناد", shipping: "الشحن", general: "عام", company: "الشركة",
  email: "البريد الإلكتروني", password: "كلمة المرور", name: "الاسم", phone: "رقم الهاتف",
  error: "خطأ", description: "الوصف", title: "العنوان", companyName: "اسم الشركة",
  order: "طلب", product: "منتج", item: "صنف", user: "مستخدم", trader: "تاجر",
  category: "تصنيف", create: "إنشاء", update: "تحديث", delete: "حذف",
  activate: "تفعيل", deactivate: "إلغاء التفعيل", approve: "قبول", merge: "دمج", reject: "رفض",
  doorType: "نوع الباب", machineType: "نوع الماكينة", controlType: "نوع التحكم",
  cabinType: "نوع الكابينة", doorOriginPreference: "منشأ الباب", machineOriginPreference: "منشأ الماكينة",
  capacityKg: "الحمولة (كجم)", stops: "عدد الوقفات", speedMps: "السرعة (متر/ث)",
  COMPOSITE: "عرض مجمع", MARKET: "سعر السوق", ADMIN_OVERRIDE_PRICE: "سعر الإدارة",
  // Services platform
  NEW_INSTALLATION: "تركيب جديد", REPAIR: "إصلاح", MAINTENANCE_CONTRACT: "عقد صيانة", MODERNIZATION: "تحديث",
  PENDING_PAYMENT: "بانتظار الدفع", SCHEDULED: "تم تحديد الموعد", INSPECTED: "تمت المعاينة",
  DECLINED: "مرفوض", IN_PROGRESS: "جاري التنفيذ", PREPARING: "جاري التجهيز", NOT_DUE: "غير مستحق",
  // Project quotations
  SUPERSEDED: "تم استبداله",
  // Superadmin purge
  USER: "مستخدم", ORDER: "طلب", PURGE: "حذف نهائي", ANONYMIZE: "إخفاء الهوية", LEFTOVERS: "بقايا حسابات محذوفة",
  // WhatsApp channel
  BOT: "المساعد الآلي", HUMAN: "موظف", IN: "وارد", OUT: "صادر", AI: "ذكاء اصطناعي", AGENT: "موظف الدعم",
  NOTIFICATION: "إشعار", SYSTEM: "النظام", QUEUED: "في الانتظار", SENT: "تم الإرسال",
  // Partner (supplier / cabin-factory) join applications
  NEW: "جديد", CONTACTED: "تم التواصل", SUPPLIER: "مورد", CABIN_FACTORY: "مصنع كبائن", FACTORY: "مصنع",
  // Business team (BusinessMember role / status)
  OWNER: "المالك", SALES: "المبيعات", ACCOUNTS: "الحسابات", INVITED: "مدعو", REMOVED: "تمت إزالته",
  // Open market (part requests, offers, reports, deal answers)
  VERIFICATION_DOC: "مستند توثيق", AUDIO: "تسجيل صوتي", HELD_BALANCE: "من المبالغ المحتجزة",
  PART_REQUEST_NEW: "طلب قطعة جديد", PART_OFFER_RECEIVED: "عرض سعر جديد على طلب قطعة",
  PRO_VERIFICATION_SUBMITTED: "طلب توثيق مهني جديد", PRO_VERIFICATION_REVIEWED: "مراجعة طلب التوثيق المهني",
  APP: "التطبيق", WEB: "الموقع الإلكتروني", WHATSAPP: "واتساب", PHONE: "مكالمة هاتفية",
  SHOP: "محل تاجر", CAMPAIGN: "حملة",
  TRADER_ADDED: "اتضاف مورّد",
  WITHDRAWN: "مسحوب", DISMISSED: "مرفوض", OFFER: "عرض سعر", REQUEST: "طلب قطعة",
  SPAM: "إزعاج أو محتوى غير متعلق", MISLEADING: "معلومات مضللة", ABUSIVE: "إساءة", FRAUD: "احتيال",
  NO_RESPONSE: "لا يرد أو لم يلتزم", PROHIBITED: "محتوى ممنوع", ALREADY_SOLD: "بِيع بالفعل",
  HIDE_CONTENT: "إخفاء المحتوى", MUTE_TRADER: "إيقاف التاجر", HIDE_REVIEW: "إخفاء التقييم",
  BOUGHT: "اشترى عبر مونترا", NOT_YET: "ليس بعد", BOUGHT_ELSEWHERE: "اشترى من مكان آخر", GAVE_UP: "لم يعد يحتاجها",
  // Services (providers, contracts, visits)
  TECHNICIAN: "فني", COMPANY: "شركة", PROVIDER: "مقدّم خدمة", JOB: "طلب خدمة",
  ELEVATOR: "أعمال المصاعد", SITE_WORKS: "أعمال الموقع", ENGINEERING: "هندسة وتصميم", LOGISTICS: "نقل ومعدات",
  FREE: "مجاني", SUBSCRIBED: "مشترك", EXEMPT: "شريك (بلا حدود)",
  MUTE_PROVIDER: "إيقاف مقدّم الخدمة", HIDE_PROVIDER: "إخفاء مقدّم الخدمة",
  PROPOSED: "عرض بانتظار العميل", LOGGED: "بانتظار تأكيد العميل", DISPUTED: "معترض عليها",
  HIRED: "تعاقد عبر مونترا", HIRED_ELSEWHERE: "تعاقد مع جهة أخرى", NO_DEAL: "لم يتم الاتفاق",
  // Tenders
  AWARDED: "تمت الترسية", EXPIRED_NO_BIDS: "انتهت دون عروض", JOINED: "منضم",
  CREATION: "رسوم إنشاء", ENTRY: "رسوم دخول",
  // Used market
  WORKING_TESTED: "تعمل ومجرّبة", NEEDS_SERVICE: "تحتاج صيانة", FOR_PARTS: "للتفكيك", NEW_SURPLUS: "جديدة (فائض)",
  FIXED: "سعر ثابت", NEGOTIABLE: "قابل للتفاوض", RESERVED: "محجوز", SOLD: "مباع",
  LISTING: "إعلان", SELLER: "بائع", WANTED: "إعلان مطلوب", MUTE_SELLER: "إيقاف البائع", MARK_FRAUD: "تصنيف كاحتيال",
};

export function arabicLabel(value?: string | null): string {
  if (!value) return "غير متاح";
  return labels[value] ?? labels[value.toUpperCase()] ?? value;
}

/**
 * Catalog rows carry both names. The admin UI is Arabic, so show `nameAr` and
 * fall back to the English name only when the row has none — a scraped product
 * with no Arabic name must still be readable, not blank.
 */
export function arabicName(
  entity?: { name?: string | null; nameAr?: string | null } | null
): string {
  const ar = entity?.nameAr?.trim();
  const en = entity?.name?.trim();
  return ar || en || "غير متاح";
}

const errorMessages: Record<string, string> = {
  "There is more to delete than you reviewed. Check the list again.": "زادت السجلات عما راجعته. راجع القائمة الجديدة ثم احذف.",
  "Invalid credentials": "البريد الإلكتروني أو كلمة المرور غير صحيحة",
  "Unauthorized": "يرجى تسجيل الدخول مرة أخرى",
  "Forbidden": "ليس لديك صلاحية لتنفيذ هذا الإجراء",
  "User with this email already exists": "يوجد حساب مسجل بهذا البريد الإلكتروني",
  "Email already in use": "البريد الإلكتروني مستخدم بالفعل",
  "Current password is incorrect": "كلمة المرور الحالية غير صحيحة",
  "User not found": "المستخدم غير موجود", "Trader not found": "التاجر غير موجود",
  "Customer not found": "العميل غير موجود", "Item not found": "الصنف غير موجود",
  "Category not found": "التصنيف غير موجود", "Brand not found": "العلامة التجارية غير موجودة",
  "Project not found": "المشروع غير موجود", "Order not found": "الطلب غير موجود",
  "Listing not found": "العرض غير موجود", "Cabin manufacturer not found": "مصنع الكبائن غير موجود",
  "Listing is not pending review": "هذا العرض لا ينتظر المراجعة",
  "Action must be APPROVE or REJECT": "يجب اختيار القبول أو الرفض",
  "categoryId is required for recategorize": "اختر التصنيف الجديد أولًا",
  "Provide either ids or filter": "حدد المنتجات أو شروط التصفية أولًا",
  "Return request not found": "طلب المرتجع غير موجود",
  "Exchange returns are not refunded — the replacement is delivered instead": "مرتجعات الاستبدال لا يُرد مبلغها؛ يتم تسليم البديل بدلًا من ذلك",
  "refundReference is required for a BANK_TRANSFER refund": "أدخل مرجع التحويل البنكي",
  "refundReference is required for a INSTAPAY refund": "أدخل مرجع تحويل إنستاباي",
  "Return status was changed by another process — reload and try again": "تم تغيير حالة المرتجع من مستخدم آخر. حدّث الصفحة وحاول مرة أخرى",
  "This ticket is closed. Open a new ticket to continue.": "هذه التذكرة مغلقة. غيّر حالتها أولًا للرد عليها",
  "body must not be empty": "اكتب نص الرد أولًا",
  // Open market admin operations
  "This request no longer accepts offers": "الطلب لم يعد يستقبل عروضًا",
  "The request is hidden by moderation; unhide it first": "الطلب مخفي بقرار الإشراف؛ أظهره أولًا",
  "Open request not found": "لا يوجد طلب مفتوح بهذا الرقم",
  "Request not found": "الطلب غير موجود", "Offer not found": "العرض غير موجود",
  "The end date must be in the future": "يجب أن يكون تاريخ الانتهاء في المستقبل",
  "This report is already closed": "تم إغلاق هذا البلاغ بالفعل",
  "Nothing to hide for this report": "لا يوجد محتوى يمكن إخفاؤه لهذا البلاغ",
  "This report is not about a trader": "هذا البلاغ لا يخص تاجرًا",
  "The review does not belong to this report": "التقييم لا يخص هذا البلاغ",
  "reviewId is required": "اختر التقييم أولًا",
  "Review not found": "التقييم غير موجود",
  "Invalid mobile number for the selected country": "رقم الجوال غير صحيح للدولة المختارة",
  "countryCode is required": "اختر الدولة",
  "Unknown category": "تصنيف غير معروف",
  "This number already signs in as a customer account": "هذا الرقم مسجل بالفعل كحساب عميل",
  "Another account already uses this number": "هذا الرقم مستخدم في حساب آخر",
  "A company with a similar name already exists": "توجد شركة باسم مشابه. عدّل اسم الشركة",
  "This application was already approved": "تم قبول هذا الطلب من قبل",
  "Create cabin factories from the cabin manufacturers page": "أنشئ مصانع الكبائن من صفحة مصانع الكبائن",
  "Requests use this region: deactivate it instead": "توجد طلبات مرتبطة بهذه المنطقة؛ أوقفها بدلًا من حذفها",
  "This region already exists": "هذه المنطقة موجودة بالفعل",
  "Region not found": "المنطقة غير موجودة",
  "Unknown country": "دولة غير معروفة",
};

/**
 * Error codes the API returns in the `error` field. Preferred over the prose
 * message: the wording can change without the UI going back to a generic
 * "action failed".
 */
const errorCodes: Record<string, string> = {
  CATEGORY_NOT_LEAF: "القسم الذي اختاره المورّد قسم رئيسي — اختر قسمًا فرعيًا",
  // Admin two-factor (TOTP)
  TOTP_ENROLLMENT_REQUIRED: "التحقق بخطوتين مطلوب لحسابات المسؤولين. فعّل تطبيق المصادقة للمتابعة.",
  TOTP_CODE_INVALID: "الرمز غير صحيح أو انتهت صلاحيته",
  TOTP_CHALLENGE_EXPIRED: "انتهت مهلة التحقق. سجّل الدخول من جديد.",
  TOTP_CHALLENGE_LOCKED: "محاولات خاطئة كثيرة. سجّل الدخول من جديد.",
  TOTP_ALREADY_ENABLED: "التحقق بخطوتين مفعّل بالفعل",
  TOTP_NOT_ENABLED: "التحقق بخطوتين غير مفعّل",
  TOTP_NOT_STARTED: "ابدأ الإعداد أولًا",
  TOTP_KEY_MISSING: "لم يُضبط مفتاح تشفير التحقق بخطوتين على الخادم. اطلب من فريق التشغيل ضبط TOTP_ENCRYPTION_KEY.",
};

export function arabicErrorCode(code?: string | null): string | undefined {
  return code ? errorCodes[code] : undefined;
}

/** Keeps Arabic server messages and translates validation errors for the admin UI. */
export function arabicErrorMessage(message: unknown, status?: number): string {
  if (Array.isArray(message)) {
    return message.map((entry) => arabicErrorMessage(entry, status)).join("، ");
  }
  if (typeof message === "string") {
    if (errorMessages[message]) return errorMessages[message];
    if (/[\u0600-\u06ff]/.test(message)) return message;
    if (/email.*email/i.test(message)) return "البريد الإلكتروني غير صالح";
    const minimum = message.match(/^(\w+) must be longer than or equal to (\d+) characters$/);
    if (minimum) return `يجب ألا يقل ${arabicLabel(minimum[1])} عن ${minimum[2]} أحرف`;
    const required = message.match(/^(\w+) should not be empty$/);
    if (required) return `${arabicLabel(required[1])} مطلوب`;
    const number = message.match(/^(\w+) must be a number/);
    if (number) return `يجب أن يكون ${arabicLabel(number[1])} رقمًا`;
    if (/Cannot delete.*factory/i.test(message)) {
      return "لا يمكن حذف مصنع مرتبط بطلبات أو تصميمات. يمكنك إلغاء تفعيله.";
    }
    if (/Cannot delete.*brand|still use this brand/i.test(message)) {
      return "لا يمكن حذف علامة تجارية مرتبطة بمنتجات. غيّر العلامة التجارية لهذه المنتجات أولًا.";
    }
    if (/already exists|unique constraint|duplicate/i.test(message)) return "هذه البيانات موجودة بالفعل. استخدم قيمة مختلفة.";
  }
  if (status === 401) return "انتهت الجلسة. يرجى تسجيل الدخول مرة أخرى";
  if (status === 403) return "ليس لديك صلاحية لتنفيذ هذا الإجراء";
  if (status === 404) return "البيانات المطلوبة غير موجودة";
  if (status === 409) return "يتعارض هذا الإجراء مع بيانات مرتبطة. راجع البيانات وحاول مرة أخرى";
  if (status === 413) return "حجم الملف أكبر من الحد المسموح";
  if (status === 429) return "طلبات كثيرة في وقت قصير. انتظر قليلًا وحاول مرة أخرى";
  if (status && status >= 500) return "حدث خطأ في الخادم. يرجى المحاولة مرة أخرى";
  if (!status) return "تعذر الاتصال بالخادم. تحقق من الاتصال وحاول مرة أخرى";
  return "تعذر تنفيذ الإجراء. راجع البيانات المدخلة وحاول مرة أخرى";
}

/**
 * Arabic reason for a failed API call (an axios error or anything thrown):
 *   toast.error(`تعذّر حفظ التغييرات: ${apiErrorText(e)}`)
 */
export function apiErrorText(error: unknown): string {
  const err = error as { response?: { data?: { message?: unknown }; status?: number }; message?: string } | null;
  return arabicErrorMessage(err?.response?.data?.message ?? err?.message, err?.response?.status);
}

const settings: Record<string, { label: string; description: string }> = {
  cabin_commission_rate: { label: "نسبة عمولة الكبائن (%)", description: "هامش يضاف إلى طلبات الكبائن المخصصة دون سقف (4 تعني 4%)." },
  credit_limit_default_egp: { label: "الحد الائتماني الافتراضي للتاجر (ج.م)", description: "أقصى رصيد عمولات مستحقة قبل إيقاف إسناد طلبات جديدة للتاجر. 0 يلغي الحد." },
  cabin_deposit_percent: { label: "نسبة عربون الكبائن", description: "العربون المطلوب قبل بدء التصنيع (0.4 تعني 40%). 0 يلغي العربون." },
  return_window_days: { label: "فترة الإرجاع (أيام)", description: "عدد الأيام بعد التسليم المتاحة للعميل لطلب إرجاع." },
  listing_stale_days: { label: "مدة تقادم العروض (أيام)", description: "العروض التي لم تُحدّث خلال هذه المدة تفقد 50% من درجة الإسناد. 0 يلغي العقوبة." },
  reliability_min_score: { label: "الحد الأدنى للموثوقية", description: "يُستبعد التجار الأقل من هذه الدرجة (0–100) من الإسناد التلقائي." },
  loyalty_enabled: { label: "تفعيل برنامج الولاء", description: "1 لتفعيل الخصومات المتدرجة للعملاء، و0 لإيقاف البرنامج." },
  loyalty_window_days: { label: "فترة الولاء (أيام)", description: "الفترة المتحركة لقيمة الطلبات المسلمة المستخدمة لتحديد مستوى العميل." },
  loyalty_silver_threshold_egp: { label: "الحد الفضي (ج.م)", description: "قيمة الطلبات المسلمة خلال الفترة المطلوبة للوصول إلى المستوى الفضي." },
  loyalty_gold_threshold_egp: { label: "الحد الذهبي (ج.م)", description: "قيمة الطلبات المسلمة خلال الفترة المطلوبة للوصول إلى المستوى الذهبي." },
  loyalty_silver_discount: { label: "نسبة الخصم الفضي", description: "خصم طلبات العملاء الفضيين (0.01 تعني 1%)." },
  loyalty_gold_discount: { label: "نسبة الخصم الذهبي", description: "خصم طلبات العملاء الذهبيين (0.02 تعني 2%)." },
  loyalty_margin_guard: { label: "نسبة حماية الهامش", description: "لا يتجاوز الخصم هذه النسبة من هامش ربح المنصة لضمان عدم الخسارة." },
  loyalty_monthly_cap_egp: { label: "السقف الشهري لخصومات الولاء (ج.م)", description: "أقصى إجمالي خصم لكل عميل في الشهر. 0 يلغي السقف." },
  commission_rate: { label: "نسبة العمولة", description: "نسبة عمولة المنصة على سعر المورد (0.03 تعني 3%)." },
  commission_max_cap_egp: { label: "الحد الأقصى للعمولة (ج.م)", description: "حد العمولة لكل وحدة. يُستخدم عندما تكون شرائح العمولة فارغة أو غير صالحة." },
  commission_bands: { label: "شرائح العمولة التنازلية", description: "شرائح هامشية تُطبق على سعر المورد. أدخل مصفوفة JSON مرتبة حسب الحد الأعلى، مع حد null للشريحة الأخيرة." },
  minimum_margin_rate: { label: "الحد الأدنى لهامش الربح", description: "نسبة الهامش لضمان زيادة سعر البيع على سعر المورد (0.01 تعني 1%)." },
  assignment_availability_weight: { label: "وزن التوفر عند الإسناد (%)", description: "وزن توفر التاجر من 0 إلى 100؛ كلما زاد أصبح التوفر أهم." },
  assignment_distance_weight: { label: "وزن المسافة عند الإسناد (%)", description: "وزن قرب التاجر من 0 إلى 100؛ كلما زاد أصبح القرب أهم." },
  assignment_price_weight: { label: "وزن السعر عند الإسناد (%)", description: "وزن سعر التاجر من 0 إلى 100؛ كلما زاد أصبح السعر الأقل أهم." },
  availability_acceptance_weight: { label: "وزن معدل قبول الطلبات (%)", description: "وزن نسبة الطلبات المقبولة إلى إجمالي الطلبات المسندة في حساب التوفر." },
  availability_stock_weight: { label: "وزن توفر المخزون (%)", description: "وزن المخزون الحالي مقارنة بأعلى مخزون سابق في حساب التوفر." },
  availability_completion_weight: { label: "وزن معدل إكمال الطلبات (%)", description: "وزن نسبة الطلبات المسلمة إلى المقبولة في حساب التوفر." },
  shipping_base_cost: { label: "تكلفة الشحن الأساسية (ج.م)", description: "تكلفة الشحن الأساسية المطبقة على جميع الطلبات." },
  shipping_per_km_rate: { label: "تكلفة الشحن لكل كيلومتر (ج.م)", description: "تكلفة كل كيلومتر في حساب الشحن حسب المسافة." },
  shipping_per_volume_rate: { label: "تكلفة الشحن لكل سم³ (ج.م)", description: "تكلفة كل سنتيمتر مكعب في حساب الشحن حسب الحجم." },
  shipping_per_weight_rate: { label: "تكلفة الشحن لكل كجم (ج.م)", description: "تكلفة كل كيلوجرام في حساب الشحن حسب الوزن." },
  shipping_max_cost: { label: "الحد الأقصى للشحن (ج.م)", description: "سقف تكلفة الشحن لمنع الرسوم المفرطة." },
  platform_bank_details: { label: "حساب المنصة البنكي / إنستاباي", description: "بيانات الحساب بصيغة JSON ‏{bankName, accountName, accountNumber, iban, instapay, notes}. يجب ملؤه قبل التشغيل: إليه تُحوَّل عرابين العملاء وشحن المحافظ وسداد فواتير عمولات الموردين." },
  support_email: { label: "بريد الدعم", description: "بريد دعم العملاء المستخدم في الفواتير والتواصل." },
  shipping_class_rates: { label: "أسعار فئات الشحن", description: "أسعار الشحن حسب فئة الصنف والمحافظة." },
};

export function arabicSetting(key: string, label?: string | null, description?: string | null) {
  return settings[key] ?? { label: label || key, description: description || "" };
}

export function arabicDeletionReason(reason: string): string {
  if (!reason.startsWith("used in ")) return reason;
  const references: Record<string, string> = {
    orders: "طلبات", BOMs: "قوائم مواد", "supplier listings": "عروض موردين", "item requests": "طلبات أصناف",
  };
  return "مرتبط بـ: " + reason.slice(8).split(", ").map((value) => references[value] ?? value).join("، ");
}

const systemTitles: Record<string, string> = {
  "New Order": "طلب جديد", "Order Status Updated": "تحديث حالة الطلب",
  "New Support Ticket": "تذكرة دعم جديدة", "New SubOrder Assigned": "طلب فرعي جديد مسند",
  "SubOrder Accepted": "قبول طلب فرعي", "SubOrder Rejected": "رفض طلب فرعي",
  "SubOrder Shipped": "شحن طلب فرعي", "SubOrder Delivered": "تسليم طلب فرعي",
  "Payment Received": "استلام دفعة", "Delivery Failed": "تعذر التسليم",
  "Order Part Cancelled": "إلغاء جزء من الطلب", "Delivery Rescheduled": "إعادة جدولة التسليم",
  "Listing Price Flagged": "عرض يحتاج مراجعة السعر", "Price review required": "السعر يحتاج إلى مراجعة",
};

/** Translate generated system text while leaving names and user content intact. */
export function arabicSystemText(text?: string | null): string {
  if (!text) return "";
  if (systemTitles[text]) return systemTitles[text];
  const rules: Array<[RegExp, (...values: string[]) => string]> = [
    [/^Order #(.+) created$/, (id) => `تم إنشاء الطلب رقم ${id}`],
    [/^Order #(.+) status changed from (\w+) to (\w+)$/, (id, from, to) => `تغيرت حالة الطلب ${id} من ${arabicLabel(from)} إلى ${arabicLabel(to)}`],
    [/^(?:Your order|Order) #(.+) status (?:has been changed|changed) to (\w+)$/, (id, status) => `تغيرت حالة الطلب ${id} إلى ${arabicLabel(status)}`],
    [/^(?:You have a new order|Order) #(.+) from (.+)$/, (id, name) => `طلب جديد رقم ${id} من ${name}`],
    [/^New support ticket from (.+)$/, (name) => `تذكرة دعم جديدة من ${name}`],
    [/^(Item|User|Trader|Category|Supplier listing for) "(.+)" (created|updated|deleted)$/, (entity, name, action) => `تم ${arabicLabel(action === "created" ? "create" : action === "updated" ? "update" : "delete")} ${entity === "Supplier listing for" ? "عرض المورد للصنف" : arabicLabel(entity.toLowerCase())} «${name}»`],
    [/^User "(.+)" status changed from (\w+) to (\w+)$/, (name, from, to) => `تغيرت حالة المستخدم «${name}» من ${arabicLabel(from)} إلى ${arabicLabel(to)}`],
    [/^Admin (created|updated|deleted) item: (.+)$/, (action, name) => `تم ${arabicLabel(action === "created" ? "create" : action === "updated" ? "update" : "delete")} الصنف «${name}» بواسطة الإدارة`],
    [/^Admin ran bulk (\w+) on (\d+) product\(s\)$/, (action, count) => `نفذت الإدارة إجراء ${arabicLabel(action)} على ${count} منتج`],
    [/^SubOrder (.+) status changed from (\w+) to (\w+)$/, (id, from, to) => `تغيرت حالة الطلب الفرعي ${id} من ${arabicLabel(from)} إلى ${arabicLabel(to)}`],
    [/^SubOrder for order #(.+) (?:assigned to|accepted by|has been accepted by) (.+)$/, (id, name) => `تم إسناد أو قبول الطلب الفرعي للطلب ${id} بواسطة ${name}`],
    [/^SubOrder for order #(.+) (?:rejected by (.+)\. |has been rejected\. )Reason: (.*)$/, (id, name, reason) => `تم رفض الطلب الفرعي للطلب ${id}${name ? ` بواسطة ${name}` : ""}. السبب: ${reason}`],
    [/^You have been assigned a new SubOrder for order #(.+)$/, (id) => `تم إسناد طلب فرعي جديد للطلب ${id}`],
    [/^Your SubOrder has been (shipped|delivered)\. Order: (.+)$/, (status, id) => `تم ${status === "shipped" ? "شحن" : "تسليم"} طلبك الفرعي. الطلب: ${id}`],
    [/^Cash payment has been received for your SubOrder\. Order: (.+)$/, (id) => `تم استلام المبلغ النقدي لطلبك الفرعي. الطلب: ${id}`],
    [/^We could not deliver part of your order\. We will contact you to arrange a new delivery\. Order: (.+)$/, (id) => `تعذر تسليم جزء من طلبك. سنتواصل معك لترتيب التسليم. الطلب: ${id}`],
    [/^Part of your order has been cancelled\. Order: (.+)$/, (id) => `تم إلغاء جزء من طلبك. الطلب: ${id}`],
    [/^Your delivery has been rescheduled and is being prepared again\. Order: (.+)$/, (id) => `تمت إعادة جدولة التسليم وجارٍ التجهيز مرة أخرى. الطلب: ${id}`],
    [/^Payment for invoice (.+)$/, (id) => `دفعة للفاتورة ${id}`],
    [/^Commission accrued for (.+)$/, (id) => `عمولة مستحقة عن ${id}`],
    [/^Commission reversed for return (.+) \(refund\)$/, (id) => `عكس عمولة المرتجع ${id} (استرداد)`],
    [/^Commission waived by admin (.+)\. Reason: (.+)$/, (id, reason) => `أعفت الإدارة ${id} العمولة. السبب: ${reason}`],
    [/^Top-up (.+)$/, (id) => `شحن المحفظة ${id}`],
    [/^Your order (.+) has been confirmed by supplier$/, (id) => `أكد المورد الطلب ${id}`],
    [/^Trader rejected assignment for order (.+)\. Please assign another trader manually\.$/, (id) => `رفض التاجر إسناد الطلب ${id}. يرجى إسناده يدويًا إلى تاجر آخر.`],
    [/^Failed to automatically reassign order (.+) item after trader rejection\. Manual assignment required\.$/, (id) => `تعذرت إعادة إسناد صنف الطلب ${id} تلقائيًا بعد رفض التاجر. يلزم الإسناد اليدوي.`],
    [/^Price (.+) for "(.+)" deviates (.+) from the reference \((.+)\)\. Listing is on hold\.$/, (price, name, deviation, reference) => `سعر «${name}» (${price}) ينحرف بمقدار ${deviation} عن السعر المرجعي (${reference}). العرض موقوف للمراجعة.`],
    [/^(\d+) listing price\(s\) from an Excel import deviate strongly from the market and are on hold pending review\.$/, (count) => `${count} سعر من استيراد إكسل بعيد عن سعر السوق وموقوف حتى المراجعة.`],
  ];
  for (const [pattern, translate] of rules) {
    const match = text.match(pattern);
    if (match) return translate(...match.slice(1));
  }
  return text;
}
