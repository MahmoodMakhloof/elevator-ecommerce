/**
 * Which app a password-reset link should land on.
 *
 * Suppliers and cabin factories both live in the trader portal (the same
 * split canUsePortal() makes on the front end). Everyone else — customers,
 * and for now admins/finance, whose panel has no reset page yet — goes to the
 * storefront. The reset endpoint is public and origin-agnostic, so a
 * storefront link still works for an admin; it is only the landing page that
 * is not ideal. Give the admin panel a /reset-password route and add it here.
 */
export function resetPortalUrl(role: string | undefined): string {
  const trader =
    process.env.FRONTEND_TRADER_URL?.trim() || 'https://trader.montralift.com';
  const client =
    process.env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com';

  if (role === 'TRADER' || role === 'CABIN_MANUFACTURER') return trader;
  return client;
}

export function resetPasswordLink(role: string | undefined, rawToken: string) {
  // The token goes out raw; only its SHA-256 hash is stored, so a link built
  // from the stored value would resolve to nothing.
  return `${resetPortalUrl(role).replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;
}

/** Arabic-first, matching every other customer-facing message in the system. */
export function passwordResetEmail(args: {
  name?: string | null;
  role?: string;
  rawToken: string;
  expiresInMinutes: number;
}): { subject: string; html: string } {
  const link = resetPasswordLink(args.role, args.rawToken);
  const greeting = args.name ? `مرحباً ${escapeHtml(args.name)}،` : 'مرحباً،';

  return {
    subject: 'إعادة تعيين كلمة المرور — مونترا',
    html: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
  <body style="margin:0;padding:24px;background:#f5f6f8;font-family:Tajawal,Arial,sans-serif;color:#1a1d21;">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;">إعادة تعيين كلمة المرور</h1>
      <p style="margin:0 0 12px;line-height:1.7;">${greeting}</p>
      <p style="margin:0 0 20px;line-height:1.7;">
        وصلنا طلب لإعادة تعيين كلمة مرور حسابك في مونترا. اضغط الزر التالي لاختيار كلمة مرور جديدة.
        الرابط صالح لمدة ${args.expiresInMinutes} دقيقة.
      </p>
      <p style="margin:0 0 24px;">
        <a href="${link}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;">
          تعيين كلمة مرور جديدة
        </a>
      </p>
      <p style="margin:0 0 8px;line-height:1.7;font-size:13px;color:#5b6270;">
        لو الزر مش شغال، انسخ الرابط ده في المتصفح:
      </p>
      <p style="margin:0 0 24px;font-size:13px;word-break:break-all;color:#5b6270;">${link}</p>
      <p style="margin:0;line-height:1.7;font-size:13px;color:#5b6270;">
        لو مش إنت اللي طلبت ده، تجاهل الرسالة — كلمة مرورك ما اتغيرتش.
      </p>
    </div>
  </body>
</html>`,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sent to the OLD address after an email change. If the owner did not make the
 * change, this is their only warning that the account was taken over.
 */
export function emailChangedEmail(args: {
  name?: string | null;
  newEmail: string;
}): { subject: string; html: string } {
  const greeting = args.name ? `مرحباً ${escapeHtml(args.name)}،` : 'مرحباً،';
  return {
    subject: 'تم تغيير البريد الإلكتروني لحسابك — مونترا',
    html: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
  <body style="margin:0;padding:24px;background:#f5f6f8;font-family:Tajawal,Arial,sans-serif;color:#1a1d21;">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;">تم تغيير البريد الإلكتروني</h1>
      <p style="margin:0 0 12px;line-height:1.7;">${greeting}</p>
      <p style="margin:0 0 20px;line-height:1.7;">
        البريد الإلكتروني لحسابك في مونترا اتغيّر إلى: <strong dir="ltr">${escapeHtml(args.newEmail)}</strong>.
        كل الجلسات المفتوحة على الحساب اتقفلت.
      </p>
      <p style="margin:0;line-height:1.7;font-size:13px;color:#5b6270;">
        لو مش إنت اللي عملت التغيير ده، كلّم الدعم فوراً.
      </p>
    </div>
  </body>
</html>`,
  };
}
