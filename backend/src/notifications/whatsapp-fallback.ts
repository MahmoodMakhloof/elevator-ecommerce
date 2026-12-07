/**
 * WhatsApp template fallback for customers who have no app (no device token).
 *
 * A producer that wants one adds `...whatsappFallback(template, params, button)`
 * to the notification metadata; NotificationWhatsAppFallbackService (open-market/)
 * hears every created notification and, when the recipient user has no push
 * device, sends that approved utility template instead. Template names and their
 * parameters are listed in docs/WHATSAPP_TEMPLATES.md (the owner creates them in
 * Meta WhatsApp Manager). Pure: no I/O.
 */

/** Approved (or to-be-approved) utility templates used as the no-app fallback. */
export const FALLBACK_TEMPLATES = {
  /** {{1}} order number, {{2}} amount due, {{3}} hours left. Button: order id. */
  paymentDue: 'montra_payment_due',
  /** {{1}} order number, {{2}} short status text. Button: order id (store) or cabin order id. */
  orderUpdate: 'montra_order_update',
  /** {{1}} offers count, {{2}} job title. Button: job id. */
  jobOffers: 'montra_job_offers',
  /** {{1}} request title. Button: request id. */
  dealCheck: 'montra_deal_check',
} as const;

export type FallbackTemplate = (typeof FALLBACK_TEMPLATES)[keyof typeof FALLBACK_TEMPLATES];

export interface WhatsAppFallbackSpec {
  template: string;
  params: string[];
  button?: string;
  /**
   * Skip when the customer linked their WhatsApp for order updates
   * (User.whatsappNotify): WhatsAppOrderNotifierService already tells them.
   */
  skipIfLinked?: boolean;
}

/** WhatsApp body parameters: no newlines/tabs, no 4+ spaces, ≤ 200 chars (Meta rules). */
export function cleanTemplateParam(v: unknown): string {
  const s = String(v ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {4,}/g, '   ')
    .trim();
  return (s || '—').slice(0, 200);
}

export function whatsappFallback(
  template: string,
  params: Array<string | number>,
  button?: string | null,
  opts: { skipIfLinked?: boolean } = {},
): { whatsappFallback: WhatsAppFallbackSpec } {
  return {
    whatsappFallback: {
      template,
      params: params.map(cleanTemplateParam),
      ...(button ? { button: String(button) } : {}),
      ...(opts.skipIfLinked ? { skipIfLinked: true } : {}),
    },
  };
}

/** Reads the spec back from stored metadata; null when absent or malformed. */
export function fallbackSpecOf(metadata: unknown): WhatsAppFallbackSpec | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const f = (metadata as Record<string, unknown>).whatsappFallback as Record<string, unknown> | undefined;
  if (!f || typeof f !== 'object' || typeof f.template !== 'string' || !/^[a-z0-9_]{1,512}$/.test(f.template)) return null;
  const params = Array.isArray(f.params) ? f.params.map(cleanTemplateParam) : [];
  const button = typeof f.button === 'string' && f.button ? f.button : undefined;
  return { template: f.template, params, ...(button ? { button } : {}), ...(f.skipIfLinked === true ? { skipIfLinked: true } : {}) };
}
