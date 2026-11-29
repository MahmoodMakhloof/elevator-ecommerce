/** OWNER: foundation (root/tab layouts). Tab labels and app-level screens. */
import type { Messages } from '@montra/core';

export const nav = {
  tabs: {
    home: 'الرئيسية',
    requests: 'طلباتي',
    store: 'المتجر',
    projects: 'مشاريعي',
    account: 'حسابي',
  },
  notFound: {
    title: 'الصفحة غير موجودة',
    message: 'ربما تغيّر الرابط أو حُذفت الصفحة.',
    goHome: 'العودة إلى الرئيسية',
  },
  signInPrompt: {
    title: 'سجّل الدخول لمتابعة طلباتك',
    message: 'الدخول برقم هاتفك فقط، وسيصلك الرمز على واتساب.',
  },
} satisfies Messages;
