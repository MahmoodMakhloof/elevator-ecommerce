/** Pure texts for the applicant's «approved / rejected» notice (no Nest/Prisma imports: unit-testable). */

export interface ApplicantNotice {
  title: string;
  /** One short message: used for in-app, SMS and the email body. */
  body: string;
}

export function approvedNotice(p: { reference: string; locale?: string }): ApplicantNotice {
  return (p.locale ?? 'ar').startsWith('en')
    ? {
        title: 'Your Montra application was approved',
        body: `Application ${p.reference} is approved and your account is open. Sign in to the Montra business app with the same phone number, then add your products and choose your categories.`,
      }
    : {
        title: 'تم قبول طلب انضمامك إلى مونترا',
        body: `تم قبول طلبك ${p.reference} وفتحنا لك الحساب. ادخل تطبيق مونترا للأعمال بنفس رقم الموبايل، وبعدها أضف منتجاتك وحدد فئات السوق.`,
      };
}

export function rejectedNotice(p: { reference: string; reason?: string | null; locale?: string }): ApplicantNotice {
  return (p.locale ?? 'ar').startsWith('en')
    ? {
        title: 'Update on your Montra application',
        body: `We could not approve application ${p.reference}.${p.reason ? ` Reason: ${p.reason}.` : ''} You can apply again after fixing this.`,
      }
    : {
        title: 'بخصوص طلب انضمامك إلى مونترا',
        body: `للأسف مقدرناش نقبل طلبك ${p.reference}.${p.reason ? ` السبب: ${p.reason}.` : ''} تقدر تقدّم تاني بعد التعديل.`,
      };
}

export function noticeHtml(n: ApplicantNotice, rtl = true): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<div dir="${rtl ? 'rtl' : 'ltr'}"><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></div>`;
}
