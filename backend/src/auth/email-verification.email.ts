/**
 * Emails of the email-verification flow (security audit 2026-12-07). Modern
 * Standard Arabic by default, English for accounts whose language is English.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const isEn = (locale?: string | null) => String(locale ?? '').toLowerCase().startsWith('en');

function frame(locale: string | null | undefined, title: string, body: string): string {
  const en = isEn(locale);
  return `<!DOCTYPE html>
<html lang="${en ? 'en' : 'ar'}" dir="${en ? 'ltr' : 'rtl'}">
  <body style="margin:0;padding:24px;background:#f5f6f8;font-family:Tajawal,Arial,sans-serif;color:#1a1d21;">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;">${title}</h1>
      ${body}
    </div>
  </body>
</html>`;
}

/** The 6-digit code that proves the address. */
export function emailVerificationCodeEmail(args: {
  name?: string | null;
  code: string;
  expiresInMinutes: number;
  locale?: string | null;
}): { subject: string; html: string } {
  const en = isEn(args.locale);
  const name = args.name ? escapeHtml(args.name) : '';
  const greeting = en ? (name ? `Hello ${name},` : 'Hello,') : name ? `مرحبًا ${name}،` : 'مرحبًا،';
  const codeBlock = `<p style="margin:0 0 20px;font-size:28px;font-weight:700;letter-spacing:6px;direction:ltr;text-align:center;">${escapeHtml(args.code)}</p>`;
  return en
    ? {
        subject: 'Your Montra verification code',
        html: frame(
          args.locale,
          'Verify your email',
          `<p style="margin:0 0 12px;line-height:1.7;">${greeting}</p>
      <p style="margin:0 0 20px;line-height:1.7;">Enter this code in Montra to verify your email address. It is valid for ${args.expiresInMinutes} minutes and can be used once.</p>
      ${codeBlock}
      <p style="margin:0;line-height:1.7;font-size:13px;color:#5b6270;">If you did not create a Montra account, ignore this message. Never share this code with anyone.</p>`,
        ),
      }
    : {
        subject: 'رمز التحقق من بريدك الإلكتروني — مونترا',
        html: frame(
          args.locale,
          'تحقّق من بريدك الإلكتروني',
          `<p style="margin:0 0 12px;line-height:1.7;">${greeting}</p>
      <p style="margin:0 0 20px;line-height:1.7;">أدخل هذا الرمز في مونترا للتحقق من بريدك الإلكتروني. الرمز صالح لمدة ${args.expiresInMinutes} دقيقة، ويُستخدم مرة واحدة.</p>
      ${codeBlock}
      <p style="margin:0;line-height:1.7;font-size:13px;color:#5b6270;">إن لم تُنشئ حسابًا في مونترا فتجاهل هذه الرسالة، ولا تشارك هذا الرمز مع أي شخص.</p>`,
        ),
      };
}

/** "+201012345678" → "+20•••••5678". */
function maskPhone(phone: string): string {
  if (phone.length <= 7) return '•••';
  return `${phone.slice(0, 3)}${'•'.repeat(Math.max(phone.length - 7, 3))}${phone.slice(-4)}`;
}

export type SignInChangeEvent = 'PASSWORD_RESET' | 'PHONE_LINKED';

/**
 * Sent after a password reset or a phone link: what changed and every way the
 * account can now be signed in to. If the owner did not do it, this is their
 * warning.
 */
export function signInMethodsEmail(args: {
  name?: string | null;
  event: SignInChangeEvent;
  email?: string | null;
  loginPhone?: string | null;
  phoneRemoved?: boolean;
  locale?: string | null;
}): { subject: string; html: string } {
  const en = isEn(args.locale);
  const name = args.name ? escapeHtml(args.name) : '';
  const greeting = en ? (name ? `Hello ${name},` : 'Hello,') : name ? `مرحبًا ${name}،` : 'مرحبًا،';
  const methods: string[] = [];
  if (args.email) methods.push(en ? `Email and password: <strong dir="ltr">${escapeHtml(args.email)}</strong>` : `البريد الإلكتروني وكلمة المرور: <strong dir="ltr">${escapeHtml(args.email)}</strong>`);
  if (args.loginPhone) methods.push(en ? `Phone code (WhatsApp/SMS): <strong dir="ltr">${escapeHtml(maskPhone(args.loginPhone))}</strong>` : `رمز الهاتف (واتساب/رسالة نصية): <strong dir="ltr">${escapeHtml(maskPhone(args.loginPhone))}</strong>`);
  const what = en
    ? args.event === 'PASSWORD_RESET'
      ? 'The password of your Montra account was reset and every open session was signed out.'
      : 'A phone number was linked to your Montra account for signing in.'
    : args.event === 'PASSWORD_RESET'
      ? 'أُعيد تعيين كلمة مرور حسابك في مونترا، وأُغلقت كل الجلسات المفتوحة.'
      : 'رُبط رقم هاتف بحسابك في مونترا لتسجيل الدخول.';
  const removed = args.phoneRemoved
    ? en
      ? '<p style="margin:0 0 16px;line-height:1.7;">Because this email address had not been verified, the phone number that was linked to the account was removed. Link your own number again from your profile.</p>'
      : '<p style="margin:0 0 16px;line-height:1.7;">لأن هذا البريد الإلكتروني لم يكن مُتحقَّقًا منه، أُزيل رقم الهاتف الذي كان مرتبطًا بالحساب. اربط رقمك من صفحة الحساب من جديد.</p>'
    : '';
  const list = methods.length
    ? `<ul style="margin:0 0 20px;padding-inline-start:20px;line-height:1.9;">${methods.map((m) => `<li>${m}</li>`).join('')}</ul>`
    : '';
  return {
    subject: en ? 'Sign-in methods of your Montra account' : 'طرق تسجيل الدخول إلى حسابك — مونترا',
    html: frame(
      args.locale,
      en ? 'Your account security' : 'أمان حسابك',
      `<p style="margin:0 0 12px;line-height:1.7;">${greeting}</p>
      <p style="margin:0 0 16px;line-height:1.7;">${what}</p>
      ${removed}
      <p style="margin:0 0 8px;line-height:1.7;">${en ? 'Your account can now be signed in to with:' : 'يمكن الآن تسجيل الدخول إلى حسابك عبر:'}</p>
      ${list}
      <p style="margin:0;line-height:1.7;font-size:13px;color:#5b6270;">${en ? 'If this was not you, reset your password now and contact Montra support.' : 'إن لم تكن أنت من فعل ذلك، فأعد تعيين كلمة المرور فورًا وتواصل مع دعم مونترا.'}</p>`,
    ),
  };
}
