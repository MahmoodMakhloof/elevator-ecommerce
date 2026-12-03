/**
 * Friendly error text. Never show raw axios/backend messages — use
 * getErrorMessage(err, t) from lib/api/errors.ts, which maps to these.
 */
export const errors = {
  generic: "حدثت مشكلة، حاول مجددًا",
  loadTitle: "تعذّر تحميل البيانات",
  loadDescription: "حدثت مشكلة أثناء تحميل الصفحة. جرّب مجددًا بعد قليل.",
  network: "لا يوجد اتصال بالإنترنت أو الخادم لا يستجيب. تأكد من الاتصال وحاول مجددًا.",
  timeout: "استغرق الطلب وقتًا طويلًا. حاول مجددًا.",
  badRequest: "في البيانات المُرسلة مشكلة. راجعها وحاول مجددًا.",
  unauthorized: "يجب تسجيل الدخول أولًا.",
  sessionExpired: "انتهت الجلسة. سجّل الدخول مجددًا.",
  forbidden: "غير مسموح لك بتنفيذ هذه الخطوة.",
  notFound: "ما تبحث عنه غير موجود أو تم حذفه.",
  conflict: "هذه الخطوة تتعارض مع الحالة الحالية. حدّث الصفحة وحاول مجددًا.",
  payloadTooLarge: "الملف كبير جداً.",
  tooManyRequests: "محاولات كثيرة متتالية. انتظر دقيقة وحاول مجددًا.",
  server: "حدثت مشكلة لدينا. حاول مجددًا بعد قليل.",
  serviceUnavailable: "الخدمة غير متاحة الآن. حاول مجددًا بعد قليل.",
  invalidCredentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  currentPasswordIncorrect: "كلمة المرور الحالية غير صحيحة.",
  currentPasswordRequired: "اكتب كلمة المرور الحالية لتغيير البريد الإلكتروني.",
  invalidResetToken: "رابط تغيير كلمة المرور غير صالح أو انتهت صلاحيته.",
  emailInUse: "هذا البريد الإلكتروني مستخدم في حساب آخر.",
  accountInactive: "هذا الحساب متوقف. تواصل مع الدعم.",
  insufficientStock: "المخزون غير كافٍ.",
  invalidStatusTransition: "لا يمكن نقل الطلب إلى هذه الحالة من حالته الحالية.",
  creditBlocked: "استقبال الطلبات متوقف حتى تسدّد مستحقات المنصة.",
};
