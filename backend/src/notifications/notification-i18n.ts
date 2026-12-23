import { DEFAULT_LOCALE, formatMoney, LOCALES, normalizeLocale, PLACEHOLDER, t } from '../i18n/i18n';
import { ar, MessageKey } from '../i18n/messages/ar';

/**
 * Per-recipient language for notifications.
 *
 * Producers keep storing the Arabic title/message they always did (the web
 * inboxes, the admin dashboard and WhatsApp read those), and additionally
 * record WHICH message it was under `metadata.i18n`:
 *
 *   metadata: { orderId, ...notificationI18n('order.status.title', 'order.status.body', { orderNumber, status: msg('orderStatus.SHIPPED') }) }
 *
 * The push mirror (NotificationPushService) renders that key in the
 * recipient's language. Arabic recipients always get the stored text, byte
 * for byte, so nothing changes for them; anything missing or malformed also
 * falls back to the stored text. Rendering never throws.
 */

/** A nested message (e.g. a status label) rendered in the same language. */
export interface I18nMessageParam {
  key: MessageKey;
  params?: Record<string, string | number>;
}

/** An amount rendered with formatMoney; `currency` is a code (EGP), its label comes from `currency.<code>`. */
export interface I18nMoneyParam {
  amount: number;
  currency: string;
  decimals?: number;
}

export type I18nParam = string | number | I18nMessageParam | I18nMoneyParam;

export interface NotificationI18n {
  title: MessageKey;
  body: MessageKey;
  params?: Record<string, I18nParam>;
}

/** `{ i18n: {...} }`, to spread into a notification's metadata. */
export function notificationI18n(
  title: MessageKey,
  body: MessageKey,
  params: Record<string, I18nParam | null | undefined> = {},
): { i18n: NotificationI18n } {
  const clean: Record<string, I18nParam> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined) clean[k] = v;
  }
  return { i18n: { title, body, params: clean } };
}

/** A nested message param; an unknown key is dropped by the renderer (→ stored text). */
export function msg(key: string, params?: Record<string, string | number>): I18nMessageParam {
  return { key: key as MessageKey, ...(params ? { params } : {}) };
}

/**
 * A status label: the `<prefix>.<value>` message when one exists, else the raw
 * value (what the stored Arabic shows for an unknown status too).
 */
export function labelParam(prefix: string, value: string | null | undefined): I18nParam {
  const v = String(value ?? '');
  const key = `${prefix}.${v}`;
  return isKey(key) ? msg(key) : v;
}

export function money(amount: number | string | { toString(): string }, currency = 'EGP', decimals = 2): I18nMoneyParam {
  return { amount: Number(typeof amount === 'object' ? amount.toString() : amount), currency, decimals };
}

function isKey(k: unknown): k is MessageKey {
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ar, k);
}

function renderParam(locale: string, v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : null;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if ('key' in o) {
    if (!isKey(o.key)) return null;
    const p = o.params && typeof o.params === 'object' ? (o.params as Record<string, string | number>) : {};
    return t(locale, o.key, p);
  }
  if ('amount' in o) {
    const amount = Number(o.amount);
    if (!Number.isFinite(amount) || typeof o.currency !== 'string' || !o.currency) return null;
    const label = isKey(`currency.${o.currency}`) ? t(locale, `currency.${o.currency}` as MessageKey) : o.currency;
    const decimals = typeof o.decimals === 'number' && o.decimals >= 0 ? o.decimals : 2;
    return formatMoney(amount, label, decimals, locale);
  }
  return null;
}

/** Every `{name}` the template for `key` in `locale` needs. */
function placeholders(locale: string, key: MessageKey): string[] {
  const template = LOCALES[locale]?.messages[key] ?? ar[key];
  return Array.from(String(template).matchAll(PLACEHOLDER), (m) => m[1]);
}

/**
 * Renders a descriptor in `locale`; null when it is malformed, names an
 * unknown key, or leaves a placeholder unfilled. Pure; never throws.
 */
export function renderI18n(
  spec: unknown,
  locale: string | null | undefined,
): { title: string; body: string } | null {
  try {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return null;
    const d = spec as Record<string, unknown>;
    if (!isKey(d.title) || !isKey(d.body)) return null;
    const l = normalizeLocale(locale);
    const rawParams = d.params && typeof d.params === 'object' && !Array.isArray(d.params)
      ? (d.params as Record<string, unknown>)
      : {};
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawParams)) {
      const s = renderParam(l, v);
      if (s === null) return null;
      params[k] = s;
    }
    // A placeholder the producer did not fill means a key/params mismatch:
    // the stored sentence is better than "{orderNumber}".
    const needed = [...placeholders(l, d.title), ...placeholders(l, d.body)];
    if (needed.some((p) => params[p] === undefined)) return null;
    const title = t(l, d.title, params);
    const body = t(l, d.body, params);
    if (!title.trim()) return null;
    return { title, body };
  } catch {
    return null;
  }
}

/**
 * Title and body to show `locale`'s recipient. Pure; never throws.
 * Returns the stored text unless the locale is not Arabic AND the
 * notification carries a complete, known i18n descriptor.
 */
export function renderNotificationText(
  n: { title: string; message: string; metadata?: unknown },
  locale: string | null | undefined,
): { title: string; body: string } {
  const stored = { title: n.title, body: n.message };
  try {
    if (normalizeLocale(locale) === DEFAULT_LOCALE) return stored;
    const m = n.metadata;
    if (!m || typeof m !== 'object' || Array.isArray(m)) return stored;
    return renderI18n((m as Record<string, unknown>).i18n, locale) ?? stored;
  } catch {
    return stored;
  }
}
