/**
 * Analytics configuration, read once from the environment.
 *
 * Every id is optional and every consumer no-ops when its id is absent, so the
 * app deploys safely before the GA4 / GTM / Clarity accounts exist. Nothing is
 * injected into the page until an id is actually supplied.
 *
 * These are NEXT_PUBLIC_* because they are inlined into client-side script
 * tags by design — measurement ids are public identifiers, not secrets.
 */

export const GA4_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || "";
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || "";
export const CLARITY_PROJECT_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID || "";
/** Meta (Facebook) Pixel id; the server-side Conversions API uses META_PIXEL_ID + META_CAPI_TOKEN. */
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";

/** Search Console / Bing domain-verification tokens, rendered as <meta>. */
export const GOOGLE_SITE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "";
export const BING_SITE_VERIFICATION = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || "";

/**
 * Analytics is disabled outside production even when ids are present, so local
 * development and preview builds never pollute the property with test traffic.
 * Set NEXT_PUBLIC_ANALYTICS_DEBUG=1 to override when verifying the wiring.
 */
export const ANALYTICS_ENABLED =
  (process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_ANALYTICS_DEBUG === "1") &&
  Boolean(GA4_MEASUREMENT_ID || GTM_ID || CLARITY_PROJECT_ID || META_PIXEL_ID);

/**
 * Conversion events the SEO program measures. Centralised so the funnel is
 * defined in one place rather than spelled inconsistently at each call site —
 * a typo'd event name is invisible until a report comes back empty.
 */
export const CONVERSION_EVENTS = {
  // Someone sent a request, whatever it asks for (`lead_type`): GA's own name for it, so its lead reports fill by
  // themselves. The two before it are the steps where people leave: the form opened from a product, sign-in asked.
  generateLead: "generate_lead",
  requestStart: "request_start",
  requestSignIn: "request_signin",
  rfqSubmitted: "rfq_submitted",
  quoteRequested: "quote_requested",
  bomUploaded: "bom_uploaded",
  // GA4 recommended e-commerce names: these exact names (with an `items`
  // array) populate GA's built-in product reports, and `purchase` is marked a
  // key event automatically.
  viewItem: "view_item",
  addToCart: "add_to_cart",
  // An order placed at checkout is not a sale yet: it waits for a bank
  // transfer an admin has to confirm. order_created marks the checkout;
  // deposit_received and purchase follow the money (lib/analytics/payment-milestones).
  orderCreated: "order_created",
  depositReceived: "deposit_received",
  purchase: "purchase",
  whatsappClick: "whatsapp_click",
  phoneClick: "phone_click",
  cabinDesignStarted: "cabin_design_started",
  studioExport: "studio_export",
  // Elevator price calculator: a settled estimate, the click that asks companies for offers, and a price sent to someone.
  calculatorEstimate: "calculator_estimate",
  calculatorCta: "calculator_cta",
  calculatorShare: "calculator_share",
} as const;

export type ConversionEvent =
  (typeof CONVERSION_EVENTS)[keyof typeof CONVERSION_EVENTS];
