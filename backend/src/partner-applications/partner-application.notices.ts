/** Pure texts for the applicant's «approved / rejected» notice (no Nest/Prisma imports: unit-testable). */

export interface ApplicantNotice {
  title: string;
  /** One short message: used for in-app, SMS and the email body. Never carries a password. */
  body: string;
}

/** Sign-in details sent by email only (never in-app, SMS or push). */
export interface ApplicantCredentials {
  email: string;
  temporaryPassword: string;
}

/**
 * Where the approval notice sends the new supplier: the market settings
 * screen (categories, countries), which exists on the trader portal
 * (/dashboard/market/settings) and in the business app (trader/market-settings).
 */
export const APPROVED_NOTICE_LINK = '/dashboard/market/settings';

export function approvedNotice(p: { reference: string; locale?: string; auto?: boolean }): ApplicantNotice {
  return (p.locale ?? 'ar').startsWith('en')
    ? {
        title: 'Your Montra application was approved',
        body: `Application ${p.reference} is approved and your account is open${p.auto ? ' (pending review by our team)' : ''}. Sign in to the Montra business app or the trader portal with the same phone number, then choose your market categories and add your products.`,
      }
    : {
        title: 'تمت الموافقة على طلب انضمامك إلى مونترا',
        body: `تمت الموافقة على طلبك ${p.reference} وفُتح حسابك${p.auto ? ' (وسيراجعه فريقنا لاحقًا لتوثيقه)' : ''}. سجّل الدخول إلى تطبيق مونترا للأعمال أو بوابة التجار برقم الموبايل نفسه، ثم اختر فئات السوق وأضف منتجاتك.`,
      };
}

export function rejectedNotice(p: { reference: string; reason?: string | null; locale?: string }): ApplicantNotice {
  return (p.locale ?? 'ar').startsWith('en')
    ? {
        title: 'Update on your Montra application',
        body: `We could not approve application ${p.reference}.${p.reason ? ` Reason: ${p.reason}.` : ''} You can apply again after fixing this.`,
      }
    : {
        title: 'بشأن طلب انضمامك إلى مونترا',
        body: `نأسف، تعذّر قبول طلبك ${p.reference}.${p.reason ? ` السبب: ${p.reason}.` : ''} يمكنك التقدّم مجددًا بعد استيفاء ذلك.`,
      };
}

/** Email-only paragraph with the sign-in email and temporary password. */
export function credentialsText(c: ApplicantCredentials, locale = 'ar'): string {
  return locale.startsWith('en')
    ? `You can also sign in to the trader portal with your email ${c.email} and this temporary password: ${c.temporaryPassword} — change it from Settings › Password right after your first sign-in, and never share it.`
    : `يمكنك أيضًا تسجيل الدخول إلى بوابة التجار ببريدك ${c.email} وكلمة المرور المؤقتة هذه: ${c.temporaryPassword} — غيّرها من الإعدادات › كلمة المرور فور أول دخول، ولا تشاركها مع أحد.`;
}

export function noticeHtml(n: ApplicantNotice, rtl = true, credentials?: ApplicantCredentials): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const extra = credentials
    ? `<p>${esc(credentialsText({ ...credentials, temporaryPassword: '\u0000' }, rtl ? 'ar' : 'en')).replace(
        '\u0000',
        `<b dir="ltr" style="font-family:monospace">${esc(credentials.temporaryPassword)}</b>`,
      )}</p>`
    : '';
  return `<div dir="${rtl ? 'rtl' : 'ltr'}"><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p>${extra}</div>`;
}
