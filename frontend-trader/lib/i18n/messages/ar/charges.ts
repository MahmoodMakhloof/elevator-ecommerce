/**
 * «فواتير مونترا» — what the account pays the platform for paid services
 * (featuring a used listing, and the monthly commission on in-app maintenance contracts).
 * Separate from «مستحقات المنصة» (the order dues on the balance page). No rates, no margin:
 * only the amount of each invoice (GLOSSARY.md, owner decision 2026-09-16).
 */
export const charges = {
  title: "فواتير مونترا",
  description: "فواتير الخدمات المدفوعة على المنصة: تمييز الإعلانات وعمولة عقود الصيانة. ادفع من محفظتك أو بتحويل بنكي وارفع الإيصال، وتؤكده الإدارة.",
  loadError: "تعذّر تحميل الفواتير. حاول مجددًا.",
  openTotal: "مستحق عليك",
  openNone: "لا توجد فواتير مفتوحة",
  openHint: "فواتير لم تُسدَّد أو بانتظار تأكيد الإدارة",
  walletBalance: "رصيد محفظتك: {amount}",
  bankTitle: "حوّل المبلغ إلى هذا الحساب ثم ارفع إيصال التحويل:",
  reference: "اكتب هذا المرجع في التحويل: {code}",
  payWallet: "ادفع من المحفظة",
  walletOnlyEgp: "المحفظة بالجنيه المصري فقط. ادفع هذه الفاتورة بتحويل بنكي.",
  uploadReceipt: "رفع إيصال التحويل",
  replaceReceipt: "استبدال الإيصال",
  receiptSent: "تم إرسال الإيصال. تؤكده الإدارة قريبًا.",
  paid: "تم الدفع",
  paidWallet: "تم الدفع من المحفظة",
  cancel: "إلغاء الطلب",
  cancelled: "تم إلغاء الطلب",
  rejected: "رُفض الإيصال: {reason}",
  overdue: "متأخرة عن موعدها",
  dueOn: "الاستحقاق: {date}",
  due: "استحقاق",
  noBank: "لم تُضبط بيانات حساب المنصة بعد. تواصل مع الدعم.",
  empty: "لا توجد فواتير بعد",
  emptyHint: "تظهر هنا فواتير تمييز الإعلانات وعمولة عقود الصيانة عند وجودها.",
  ownerOnly: "فواتير مونترا يتابعها مالك الحساب.",
  kindUSED_FEATURED: "تمييز إعلان مستعمل",
  kindCONTRACT_COMMISSION: "عمولة عقد صيانة",
  kindJOB_COMMISSION: "عمولة طلب فني فوري",
  statusPENDING: "بانتظار الدفع",
  statusRECEIPT_SUBMITTED: "بانتظار تأكيد الإدارة",
  statusCONFIRMED: "مؤكَّدة",
  statusCANCELLED: "ملغاة",
  statusVOID: "مُعفاة",

  // Featuring a used listing
  featureTitle: "ميّز إعلاناتك في سوق المستعمل",
  featureIntro: "الإعلان المميز يظهر بشارة «مميز» أعلى النتائج لمدة {days#يوم:gen}. السعر {price} للإعلان الواحد. تُنشأ فاتورة تدفعها من المحفظة أو بتحويل.",
  featureNone: "لا توجد إعلانات منشورة لتمييزها.",
  featureButton: "اطلب التمييز",
  featuredUntil: "مميز حتى {date}",
  featureCreated: "تم إنشاء الفاتورة. ادفعها من الأعلى.",
  featureOff: "تمييز الإعلانات غير متاح الآن.",
};
