/**
 * Pure rules for the automatic "rate your order" request and the public
 * Montra rating. No I/O here, so every rule is unit-testable.
 *
 * Supplier identity never enters this file: the public summary is built from
 * rating/comment/date/customer-name/governorate only.
 */

/** Send the request this long after the order is delivered. */
export const REVIEW_REQUEST_DELAY_MS = 48 * 3_600_000;
/**
 * Only orders delivered within this window get a request. Keeps the first
 * deploy (and any restore) from mass-messaging customers about old orders.
 */
export const REVIEW_REQUEST_LOOKBACK_MS = 14 * 24 * 3_600_000;
/** Minimum reviews before any rating is shown or emitted in JSON-LD. */
export const PUBLIC_RATING_MIN_COUNT = 3;
export const PUBLIC_RECENT_LIMIT = 6;

export type ReviewRequestStatus = 'PENDING' | 'SENT' | 'SKIPPED';

export function reviewRequestDueAt(deliveredAt: Date): Date {
  return new Date(deliveredAt.getTime() + REVIEW_REQUEST_DELAY_MS);
}

/**
 * Should a due request be sent, or skipped? Skipped when the order is no
 * longer DELIVERED (e.g. returned/cancelled after delivery), the customer
 * already reviewed it, or the account is gone.
 */
export function reviewRequestDecision(input: {
  orderStatus: string;
  alreadyReviewed: boolean;
  userActive: boolean;
  userAnonymized: boolean;
}): { send: boolean; reason?: string } {
  if (input.orderStatus !== 'DELIVERED') return { send: false, reason: 'order no longer delivered' };
  if (input.alreadyReviewed) return { send: false, reason: 'already reviewed' };
  if (!input.userActive || input.userAnonymized) return { send: false, reason: 'customer inactive' };
  return { send: true };
}

/**
 * Egyptian phone → WhatsApp digits (E.164 without "+"), or null.
 * "01012345678", "+20 101 234 5678", "00201012345678", "201012345678" → "201012345678".
 */
export function egyptPhoneToWhatsAppDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = String(phone).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = `20${d.slice(1)}`;
  if (d.startsWith('20') && d.length === 12 && d[2] === '1') return d;
  return null;
}

export function reviewRequestPath(orderId: string): string {
  return `/orders/${orderId}/review`;
}

export function reviewRequestTexts(args: { orderNumber: string; firstName?: string | null; link: string }) {
  const hello = args.firstName ? `أهلاً ${args.firstName}،` : 'أهلاً بحضرتك،';
  return {
    title: 'قيّم تجربتك مع مونترا',
    message: `طلبك رقم ${args.orderNumber} وصل من يومين. رأيك يهمنا — قيّم تجربتك في دقيقة واحدة.`,
    whatsapp:
      `${hello}\n` +
      `طلبك رقم *${args.orderNumber}* من مونترا وصل من يومين، ونتمنى يكون كل حاجة تمام.\n` +
      `ممكن تقيّم تجربتك في دقيقة؟ رأيك بيساعدنا نحسّن الخدمة:\n${args.link}`,
    emailSubject: `قيّم تجربتك مع مونترا — طلب رقم ${args.orderNumber}`,
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function reviewRequestEmailHtml(args: { orderNumber: string; firstName?: string | null; link: string }): string {
  const greeting = args.firstName ? `مرحباً ${escapeHtml(args.firstName)}،` : 'مرحباً،';
  const link = escapeHtml(args.link);
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
  <body style="margin:0;padding:24px;background:#f5f6f8;font-family:Tajawal,Arial,sans-serif;color:#1a1d21;">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;">قيّم تجربتك مع مونترا</h1>
      <p style="margin:0 0 12px;line-height:1.7;">${greeting}</p>
      <p style="margin:0 0 20px;line-height:1.7;">
        طلبك رقم <strong dir="ltr">${escapeHtml(args.orderNumber)}</strong> وصل من يومين، ونتمنى يكون كل حاجة تمام.
        رأيك بيساعدنا نحسّن الخدمة، والتقييم مش هياخد أكتر من دقيقة.
      </p>
      <p style="margin:0 0 24px;">
        <a href="${link}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;">
          قيّم الطلب
        </a>
      </p>
      <p style="margin:0;font-size:13px;word-break:break-all;color:#5b6270;">${link}</p>
    </div>
  </body>
</html>`;
}

export function firstNameOf(name: string | null | undefined): string | null {
  const first = String(name ?? '').trim().split(/\s+/)[0];
  return first ? first : null;
}

/**
 * Public display name: "محمود م." — first name plus the initial of the next
 * word. Falls back to a neutral label for anonymized/blank accounts and for
 * names that look like an email or phone number.
 */
export function publicReviewerName(name: string | null | undefined, anonymized = false): string {
  const FALLBACK = 'عميل مونترا';
  if (anonymized) return FALLBACK;
  const raw = String(name ?? '').trim();
  if (!raw || /[@\d]/.test(raw)) return FALLBACK;
  const parts = raw.split(/\s+/).filter(Boolean);
  const first = parts[0].slice(0, 20);
  const initial = parts[1] ? `${Array.from(parts[1])[0]}.` : '';
  return initial ? `${first} ${initial}` : first;
}

/** Governorate from an order's shippingAddress JSON, if it is a sane short string. */
export function governorateOf(address: unknown): string | null {
  if (!address || typeof address !== 'object') return null;
  const g = (address as Record<string, unknown>).governorate;
  if (typeof g !== 'string') return null;
  const t = g.trim();
  return t && t.length <= 40 ? t : null;
}

export interface SummaryRow {
  orderId: string | null;
  rating: number;
  comment: string | null;
  createdAt: Date;
  userName: string | null;
  userAnonymized: boolean;
  shippingAddress: unknown;
}

export interface PublicReviewSummary {
  average: number;
  count: number;
  recent: Array<{ rating: number; comment: string; name: string; governorate: string | null; date: string }>;
}

/**
 * One order review is stored as N rows (one per fulfilling supplier). Collapse
 * to one entry per order before averaging, then pick the newest commented ones.
 * `rows` must be newest-first.
 */
export function buildPublicSummary(rows: SummaryRow[], recentLimit = PUBLIC_RECENT_LIMIT): PublicReviewSummary {
  const seen = new Set<string>();
  const unique: SummaryRow[] = [];
  for (const r of rows) {
    if (!r.orderId || seen.has(r.orderId)) continue;
    seen.add(r.orderId);
    unique.push(r);
  }
  const count = unique.length;
  const average = count ? Math.round((unique.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  const recent = unique
    .filter((r) => (r.comment ?? '').trim().length > 0)
    .slice(0, recentLimit)
    .map((r) => ({
      rating: r.rating,
      comment: (r.comment ?? '').trim().slice(0, 500),
      name: publicReviewerName(r.userName, r.userAnonymized),
      governorate: governorateOf(r.shippingAddress),
      date: r.createdAt.toISOString(),
    }));
  return { average, count, recent };
}
