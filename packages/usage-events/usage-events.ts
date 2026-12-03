/**
 * Client usage-event names. Single source for the web apps and @montra/core.
 * Must equal CLIENT_EVENT_NAMES in backend/src/analytics/event-catalogue.ts
 * (checked by backend/src/analytics/event-catalogue.spec.ts).
 */
export type UsageEventName =
  | "app_opened"
  | "screen_view"
  | "search_performed"
  | "signin_started"
  | "market.request_form_opened"
  | "market.offer_viewed"
  | "market.request_viewed"
  | "store.product_viewed"
  | "store.cart_added"
  | "store.checkout_started"
  | "services.job_form_opened"
  | "services.provider_viewed"
  | "tenders.form_opened"
  | "tenders.viewed"
  | "used.listing_viewed"
  | "used.listing_form_opened"
  | "deal.prompt_shown"
  | "needs.opened"
  | "needs.answered"
  | "needs.routed"
  | "store.used_alternative_clicked"
  | "used.new_equivalent_clicked";
