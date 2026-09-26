/**
 * Friendly error text. Never show raw axios/backend messages — use
 * getErrorMessage(err, t) from lib/api/errors.ts, which maps to these.
 */
export const errors = {
  generic: "حصلت مشكلة، حاول تاني",
  loadTitle: "معرفناش نحمّل البيانات",
  loadDescription: "حصلت مشكلة وإحنا بنحمّل الصفحة. جرّب تاني بعد شوية.",
  network: "مفيش اتصال بالإنترنت أو السيرفر مش بيرد. اتأكد من النت وحاول تاني.",
  timeout: "الطلب خد وقت طويل. حاول تاني.",
  badRequest: "البيانات اللي اتبعتت فيها مشكلة. راجعها وحاول تاني.",
  unauthorized: "لازم تسجل دخول الأول.",
  sessionExpired: "الجلسة خلصت. سجّل دخول تاني.",
  forbidden: "مش مسموح لك تعمل الخطوة دي.",
  notFound: "اللي بتدور عليه مش موجود أو اتمسح.",
  conflict: "الخطوة دي متعارضة مع حالة حالية. حدّث الصفحة وحاول تاني.",
  payloadTooLarge: "الملف كبير جداً.",
  tooManyRequests: "محاولات كتير ورا بعض. استنى دقيقة وحاول تاني.",
  server: "حصلت مشكلة عندنا. حاول تاني بعد شوية.",
  serviceUnavailable: "الخدمة مش متاحة دلوقتي. حاول تاني بعد شوية.",
  invalidCredentials: "الإيميل أو كلمة المرور غلط.",
  currentPasswordIncorrect: "كلمة المرور الحالية غلط.",
  currentPasswordRequired: "اكتب كلمة المرور الحالية عشان تغيّر الإيميل.",
  invalidResetToken: "لينك تغيير كلمة المرور مش صالح أو انتهت صلاحيته.",
  emailInUse: "الإيميل ده مستخدم في حساب تاني.",
  accountInactive: "الحساب ده متوقف. كلّم الدعم.",
  insufficientStock: "المخزون مش كفاية.",
  invalidStatusTransition: "مينفعش تنقل الطلب للحالة دي من حالته الحالية.",
  creditBlocked: "استقبال الطلبات واقف لحد ما تسدّد مستحقات المنصة.",
};
