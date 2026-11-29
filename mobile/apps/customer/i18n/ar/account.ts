/** OWNER: agent "customer-market". Account tab and settings (language, country, profile, sign out) + sign-in copy. */
import type { Messages } from '@montra/core';

export const account = {
  screens: {
    language: 'اللغة',
    country: 'الدولة',
    profile: 'الملف الشخصي',
  },
  guest: 'زائر',
  guestHint: 'سجّل الدخول لمتابعة طلباتك وعروضها.',
  editProfile: 'تعديل الملف الشخصي',
  verifiedBadge: 'موثّق',
  sections: {
    activity: 'نشاطي',
    settings: 'الإعدادات',
    more: 'المزيد',
  },
  menu: {
    myRequests: 'طلباتي',
    notifications: 'الإشعارات',
    verification: 'توثيق الحساب',
    verificationDone: 'حسابك موثّق',
    verificationHint: 'للفنيين والشركات: أسعار أفضل من التجار',
    language: 'اللغة',
    country: 'دولة التسليم الافتراضية',
    countryUnset: 'تُحدد تلقائياً',
    help: 'المساعدة عبر واتساب',
    about: 'عن مونترا',
    terms: 'الشروط والأحكام',
    privacy: 'سياسة الخصوصية',
  },
  unread: {
    one: 'إشعار جديد',
    two: 'إشعاران جديدان',
    few: '{count} إشعارات جديدة',
    many: '{count} إشعاراً جديداً',
    other: '{count} إشعار جديد',
  },
  version: 'الإصدار {version}',
  helpMessage: 'السلام عليكم، أحتاج مساعدة في تطبيق مونترا.',
  openFailed: 'تعذّر فتح الرابط.',
  profile: {
    nameLabel: 'الاسم',
    nameHint: 'يظهر للتجار عند التواصل معهم.',
    nameTooShort: 'اكتب اسماً من حرفين على الأقل.',
    phoneLabel: 'رقم الدخول (واتساب)',
    phoneHint: 'لا يمكن تغيير رقم الدخول من التطبيق.',
    saved: 'تم حفظ التغييرات',
    failed: 'تعذّر حفظ التغييرات.',
  },
  language: {
    hint: 'اختر لغة التطبيق والإشعارات.',
    restart: 'سيُعاد تشغيل التطبيق لتطبيق اتجاه اللغة.',
  },
  country: {
    hint: 'نختارها تلقائياً في الطلبات الجديدة، ويمكنك تغييرها في كل طلب.',
    saved: 'تم حفظ الدولة',
    failed: 'تعذّر تحميل الدول.',
  },
  signIn: {
    title: 'أهلاً بك في مونترا',
    subtitle: 'ادخل برقم هاتفك لإرسال طلباتك ومتابعة العروض.',
    points: {
      noPassword: 'بدون كلمة مرور — رقم هاتفك يكفي',
      whatsapp: 'يصلك رمز الدخول على واتساب خلال ثوانٍ',
      free: 'إرسال الطلبات ومقارنة العروض مجاني',
    },
    terms: 'بالمتابعة فإنك توافق على',
    termsLink: 'الشروط والأحكام',
    and: 'و',
    privacyLink: 'سياسة الخصوصية',
  },
} satisfies Messages;
