/**
 * SMS fallback for sign-in codes: one provider, picked by env, sent with
 * plain fetch (no SDK). Disabled unless configured.
 *
 *   SMS_PROVIDER=twilio
 *     TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM (sender number /
 *     alphanumeric id) or TWILIO_MESSAGING_SERVICE_SID.
 *
 *   SMS_PROVIDER=http        (any gateway with an HTTP API)
 *     SMS_HTTP_URL           e.g. https://gateway.example/send?to={{to_digits}}
 *     SMS_HTTP_METHOD        POST (default) | GET
 *     SMS_HTTP_CONTENT_TYPE  application/json (default) | application/x-www-form-urlencoded
 *     SMS_HTTP_BODY          template, default {"to":"{{to}}","message":"{{text}}"}
 *     SMS_HTTP_HEADERS       JSON object, e.g. {"Authorization":"Bearer xyz"}
 *   Placeholders: {{to}} (+E.164), {{to_digits}}, {{text}}, {{code}}. Values are
 *   escaped for where they land (URL, JSON string or form field).
 *
 * No Nest imports: unit-testable on its own.
 */

export type SmsConfig =
  | {
      provider: 'twilio';
      accountSid: string;
      authToken: string;
      from: string | null;
      messagingServiceSid: string | null;
      baseUrl: string;
    }
  | {
      provider: 'http';
      url: string;
      method: 'GET' | 'POST';
      contentType: string;
      bodyTemplate: string;
      headers: Record<string, string>;
    };

export interface SmsRequest {
  url: string;
  init: { method: string; headers: Record<string, string>; body?: string };
}

const DEFAULT_HTTP_BODY = '{"to":"{{to}}","message":"{{text}}"}';

/** null when SMS is not configured (or misconfigured: never half-enabled). */
export function readSmsConfig(env: NodeJS.ProcessEnv = process.env): SmsConfig | null {
  const provider = (env.SMS_PROVIDER ?? '').trim().toLowerCase();
  if (provider === 'twilio') {
    const accountSid = (env.TWILIO_ACCOUNT_SID ?? '').trim();
    const authToken = (env.TWILIO_AUTH_TOKEN ?? '').trim();
    const from = (env.TWILIO_FROM ?? '').trim() || null;
    const messagingServiceSid = (env.TWILIO_MESSAGING_SERVICE_SID ?? '').trim() || null;
    if (!accountSid || !authToken || (!from && !messagingServiceSid)) return null;
    return {
      provider,
      accountSid,
      authToken,
      from,
      messagingServiceSid,
      baseUrl: (env.TWILIO_API_URL || 'https://api.twilio.com').replace(/\/+$/, ''),
    };
  }
  if (provider === 'http') {
    const url = (env.SMS_HTTP_URL ?? '').trim();
    if (!/^https?:\/\//i.test(url)) return null;
    const method = (env.SMS_HTTP_METHOD ?? 'POST').trim().toUpperCase() === 'GET' ? 'GET' : 'POST';
    let headers: Record<string, string> = {};
    if (env.SMS_HTTP_HEADERS?.trim()) {
      try {
        const parsed = JSON.parse(env.SMS_HTTP_HEADERS);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        headers = Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, String(v)]));
      } catch {
        return null;
      }
    }
    return {
      provider,
      url,
      method,
      contentType: (env.SMS_HTTP_CONTENT_TYPE ?? '').trim() || 'application/json',
      bodyTemplate: env.SMS_HTTP_BODY?.trim() || DEFAULT_HTTP_BODY,
      headers,
    };
  }
  return null;
}

/** The message: short, the code first so lock-screen previews show it. */
export function otpSmsText(code: string, locale?: string | null): string {
  return (locale ?? 'ar').toLowerCase().startsWith('en')
    ? `${code} is your Montra code. It expires in 5 minutes. Do not share it.`
    : `${code} رمز الدخول إلى مونترا. صالح لمدة 5 دقائق. لا تشاركه مع أحد.`;
}

/** The code sent to link an external system (Montra ERP) to the account: says so, and that it is not for anything else. */
export function linkSmsText(code: string, locale?: string | null): string {
  return (locale ?? 'ar').toLowerCase().startsWith('en')
    ? `${code} is your Montra code to link an external system (Montra ERP) to your account. Expires in 5 minutes. Do not share it with anyone else.`
    : `${code} رمز ربط نظام خارجي (مونترا ERP) بحسابك في مونترا. صالح 5 دقائق. لا تشاركه مع أي جهة أخرى، واستخدمه فقط إذا طلبت أنت الربط.`;
}

/** Explanatory WhatsApp note sent next to the standard code template when the code is for linking. */
export function linkNoteText(locale?: string | null): string {
  return (locale ?? 'ar').toLowerCase().startsWith('en')
    ? 'This code is for linking an external system (Montra ERP) to your Montra account. Do not share it with anyone else. If you did not ask for this, ignore it.'
    : 'هذا الرمز مخصص لربط نظام خارجي (مونترا ERP) بحسابك في مونترا. لا تشاركه مع أي جهة أخرى. لو لم تطلب الربط تجاهل الرسالة.';
}

type Escape = (s: string) => string;

function fill(template: string, values: Record<string, string>, escape: Escape): string {
  return template.replace(/\{\{\s*(to|to_digits|text|code)\s*\}\}/g, (_, k: string) => escape(values[k] ?? ''));
}

const jsonEscape: Escape = (s) => JSON.stringify(s).slice(1, -1);

export function buildSmsRequest(config: SmsConfig, to: string, text: string, code: string): SmsRequest {
  const values = { to, to_digits: to.replace(/^\+/, ''), text, code };
  if (config.provider === 'twilio') {
    const form = new URLSearchParams({ To: to, Body: text });
    if (config.messagingServiceSid) form.set('MessagingServiceSid', config.messagingServiceSid);
    else if (config.from) form.set('From', config.from);
    const basic = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
    return {
      url: `${config.baseUrl}/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`,
      init: {
        method: 'POST',
        headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      },
    };
  }
  const url = fill(config.url, values, encodeURIComponent);
  if (config.method === 'GET') return { url, init: { method: 'GET', headers: { ...config.headers } } };
  const isForm = config.contentType.toLowerCase().includes('x-www-form-urlencoded');
  const body = fill(config.bodyTemplate, values, isForm ? encodeURIComponent : jsonEscape);
  return { url, init: { method: 'POST', headers: { 'content-type': config.contentType, ...config.headers }, body } };
}

/** Sends one SMS; throws with the provider's status on failure (the caller logs it, never the code). */
export async function sendSms(
  config: SmsConfig,
  to: string,
  text: string,
  code: string,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  timeoutMs = 10_000,
): Promise<void> {
  const req = buildSmsRequest(config, to, text, code);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(req.url, { ...req.init, signal: controller.signal });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      // The response may echo the message (and so the code): keep only the status and a short head.
      throw new Error(`SMS provider answered ${res.status}${detail ? `: ${detail.replace(/\d{6}/g, '******').slice(0, 160)}` : ''}`);
    }
  } finally {
    clearTimeout(timer);
  }
}
