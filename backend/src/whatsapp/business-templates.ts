/**
 * WhatsApp utility templates for business notices (seller/ops audit, v9).
 * Same pattern as the open-market templates (montra_part_request …): a
 * template is sent by name with positional body params and an optional URL
 * button suffix, only once its name is configured in the environment (the
 * owner creates and gets it approved in WhatsApp Manager first; empty = off).
 * Definitions, params and copy for Meta: docs/WHATSAPP_TEMPLATES.md.
 *
 * Pure: no Nest/Prisma imports.
 */

export type BusinessTemplateKey = 'storeOrder' | 'cabinOffer' | 'duesDue' | 'partnerApproved' | 'planExpiring' | 'traderWelcome' | 'traderMonthly' | 'partRequestLink' | 'requestTracking';

export interface BusinessTemplateDef {
  key: BusinessTemplateKey;
  /** Suggested name to create in Meta. */
  suggestedName: string;
  /** Env var holding the approved name; empty/unset = template off. */
  envVar: string;
}

export const BUSINESS_TEMPLATES: Record<BusinessTemplateKey, BusinessTemplateDef> = {
  storeOrder: { key: 'storeOrder', suggestedName: 'montra_store_order', envVar: 'WA_TPL_STORE_ORDER' },
  cabinOffer: { key: 'cabinOffer', suggestedName: 'montra_cabin_offer', envVar: 'WA_TPL_CABIN_OFFER' },
  duesDue: { key: 'duesDue', suggestedName: 'montra_dues_due', envVar: 'WA_TPL_DUES_DUE' },
  partnerApproved: { key: 'partnerApproved', suggestedName: 'montra_partner_approved', envVar: 'WA_TPL_PARTNER_APPROVED' },
  planExpiring: { key: 'planExpiring', suggestedName: 'montra_plan_expiring', envVar: 'WA_TPL_PLAN_EXPIRING' },
  traderWelcome: { key: 'traderWelcome', suggestedName: 'montra_trader_welcome', envVar: 'WA_TPL_TRADER_WELCOME' },
  traderMonthly: { key: 'traderMonthly', suggestedName: 'montra_trader_monthly', envVar: 'WA_TPL_TRADER_MONTHLY' },
  /** montra_part_request with the signed reply link as the button suffix (no login). Off = the old template + request id. */
  partRequestLink: { key: 'partRequestLink', suggestedName: 'montra_part_request_link', envVar: 'WA_TPL_PART_REQUEST_LINK' },
  /** Concierge: «طلبك رقم … وصل» with the signed tracking link as the button suffix (customer, no login). */
  requestTracking: { key: 'requestTracking', suggestedName: 'montra_request_tracking', envVar: 'WA_TPL_REQUEST_TRACKING' },
};

/** The approved template name for a key, or null when the owner has not turned it on. */
export function templateName(key: BusinessTemplateKey, env: Record<string, string | undefined> = process.env): string | null {
  const v = (env[BUSINESS_TEMPLATES[key].envVar] ?? '').trim();
  return v || null;
}

export interface TemplateCall {
  key: BusinessTemplateKey;
  params: string[];
  buttonParam?: string;
}

interface NoticeLike {
  traderId?: string | null;
  type?: string | null;
  link?: string | null;
  message?: string | null;
  metadata?: unknown;
}

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : undefined;

/** Latin digits, thousands separators, «ج.م» for EGP (other currencies keep their code). */
export function waMoney(amount: number, currency = 'EGP'): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const text = n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${text} ${currency === 'EGP' ? 'ج.م' : currency}`;
}

/**
 * Which business template (if any) a created trader notification maps to:
 *  - storeOrder      sub-order assigned (ORDER_CREATED + subOrderId): {{1}} order number; button → sub-order id
 *  - cabinOffer      expiring cabin offer (cabinOrderId + offer): {{1}} order number, {{2}} hours to answer; button → cabin order id
 *  - duesDue         dues reminder (metadata.kind DUES_DUE): {{1}} amount; button none (balance page)
 *  - partnerApproved approval notice (partnerApplicationId): {{1}} application reference; button none
 *  - planExpiring    plan ends soon (metadata.kind market.plan.expiring): {{1}} days left, {{2}} end date; button none
 *  - traderWelcome   founding trader welcome (metadata.kind market.founding.welcome): {{1}} free months; button none
 *  - traderMonthly   monthly performance summary (metadata.kind market.monthly.report): {{1}} month (YYYY-MM),
 *                    {{2}} requests received, {{3}} replied, {{4}} median reply minutes («—» with no reply); button none
 */
export function businessTemplateFor(n: NoticeLike, now: Date = new Date()): TemplateCall | null {
  if (!n?.traderId) return null;
  const m = n.metadata && typeof n.metadata === 'object' && !Array.isArray(n.metadata) ? (n.metadata as Record<string, any>) : {};
  const i18nParams = (m.i18n && typeof m.i18n === 'object' ? m.i18n.params : null) ?? {};

  const subOrderId = str(m.subOrderId);
  if (n.type === 'ORDER_CREATED' && subOrderId) {
    const orderNumber = str(m.orderNumber) ?? str(i18nParams.orderNumber);
    if (orderNumber) return { key: 'storeOrder', params: [orderNumber], buttonParam: subOrderId };
  }
  const cabinOrderId = str(m.cabinOrderId);
  if (cabinOrderId && (m.offer === true || m.timeoutAt != null)) {
    const orderNumber = str(m.orderNumber);
    const timeout = m.timeoutAt ? new Date(m.timeoutAt) : null;
    const hours = timeout && !Number.isNaN(timeout.getTime()) ? Math.max(1, Math.round((timeout.getTime() - now.getTime()) / 3_600_000)) : null;
    if (orderNumber && hours) return { key: 'cabinOffer', params: [orderNumber, String(hours)], buttonParam: cabinOrderId };
  }
  if (m.kind === 'DUES_DUE') {
    const amount = Number(m.amount);
    if (Number.isFinite(amount) && amount > 0) return { key: 'duesDue', params: [waMoney(amount, str(m.currency) ?? 'EGP')] };
  }
  if (m.kind === 'market.plan.expiring') {
    const days = str(i18nParams.days);
    const date = str(i18nParams.date);
    if (days && date) return { key: 'planExpiring', params: [days, date] };
  }
  if (m.kind === 'market.founding.welcome') {
    const months = str(i18nParams.months);
    if (months) return { key: 'traderWelcome', params: [months] };
  }
  if (m.kind === 'market.monthly.report') {
    const month = str(i18nParams.month);
    const received = str(i18nParams.received);
    const replied = str(i18nParams.replied);
    const minutes = str(i18nParams.minutes);
    if (month && received && replied && minutes) return { key: 'traderMonthly', params: [month, received, replied, minutes] };
  }
  const reference = str(m.partnerApplicationReference);
  if (str(m.partnerApplicationId) && reference) return { key: 'partnerApproved', params: [reference] };
  return null;
}
