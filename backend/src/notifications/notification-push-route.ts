/**
 * Maps a stored notification (type + metadata + link) to the `data` payload of
 * the app push that mirrors it, so a tap opens the right screen.
 *
 * Pure: no I/O, safe to unit test. The screen values are the contract with the
 * mobile apps' `notificationRoutes.ts` resolvers:
 *
 *   customer app  — store-order, store-return, wallet, project, quote-request,
 *                   service-request, cabin-order, cabin-designs, maintenance, verification,
 *                   request, support-ticket, tender (owner), tender-bid (bidder: business app),
 *                   service-job, rate-provider, provider-profile, service-contract (services, customer side),
 *                   provider-job, provider-subscription, provider-contract (services, provider side: a provider
 *                   is a customer account, so the business app receives these too)
 *   both apps     — used-listing, used-wanted, used-contacts (used market, used-market/: any
 *                   account buys and sells, so both apps resolve these)
 *   business app  — trader-order, trader-return, trader-project-order,
 *                   cabin-offer, cabin-order, support-ticket, trader-request, market-plan
 *
 * `id` is always the id the app route needs. A few screens also carry the
 * same id under a descriptive key (orderId, returnId, projectId…) for
 * resolvers that read those.
 */

export type PushAudience = 'customer' | 'trader';

export interface PushRoute {
  screen: string;
  id?: string;
  /** Extra string fields copied into the push `data` (aliases / context). */
  extra?: Record<string, string>;
}

export interface RoutableNotification {
  type?: string | null;
  metadata?: unknown;
  link?: string | null;
}

/**
 * Notification types whose producers push on their own, per recipient locale
 * and with delivery bookkeeping (open market: `pushSentAt`, `offersNotified`;
 * verification). The central mirror skips them so nobody is pushed twice.
 */
export const SELF_PUSHED_TYPES: ReadonlySet<string> = new Set([
  'PART_REQUEST_NEW',
  'PART_OFFER_RECEIVED',
  'PRO_VERIFICATION_REVIEWED',
]);

function str(v: unknown): string | undefined {
  if (typeof v === 'string' && v.trim()) return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

function meta(n: RoutableNotification): Record<string, unknown> {
  const m = n.metadata;
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
}

/** `/a/b/<id>` (query string ignored) → id when the path starts with one of the prefixes. */
function idFromLink(link: string | null | undefined, prefixes: string[]): string | undefined {
  if (!link || typeof link !== 'string') return undefined;
  const path = link.split(/[?#]/)[0];
  for (const prefix of prefixes) {
    if (path.startsWith(prefix)) {
      const rest = path.slice(prefix.length).split('/')[0];
      if (rest) return decodeURIComponent(rest);
    }
  }
  return undefined;
}

/** Used market (used-market/used-market.util.ts notifyUsed): same screens in both apps. */
function usedRoute(m: Record<string, unknown>): PushRoute | null {
  if (str(m.usedRevealId)) return { screen: 'used-contacts', ...(str(m.usedListingId) ? { extra: { listingId: str(m.usedListingId)! } } : {}) };
  const usedWantedId = str(m.usedWantedId);
  if (usedWantedId) return { screen: 'used-wanted', id: usedWantedId };
  const usedListingId = str(m.usedListingId);
  if (usedListingId) return { screen: 'used-listing', id: usedListingId };
  return null;
}

function customerRoute(n: RoutableNotification): PushRoute | null {
  const m = meta(n);
  const type = n.type ?? '';

  if (type === 'PRO_VERIFICATION_REVIEWED' || type === 'PRO_VERIFICATION_SUBMITTED') {
    return { screen: 'verification' };
  }
  // Services (PROVIDERS, providers/ + service-jobs/).
  const providerJobId = str(m.providerJobId);
  if (providerJobId) return { screen: 'provider-job', id: providerJobId };
  const providerSubscriptionId = str(m.providerSubscriptionId);
  if (providerSubscriptionId) return { screen: 'provider-subscription', id: providerSubscriptionId };
  // Maintenance contracts (service-jobs/service-contracts.service.ts): customer «عقودي» / provider «عقود الصيانة».
  const serviceContractId = str(m.serviceContractId);
  if (serviceContractId) return { screen: m.contractRole === 'provider' ? 'provider-contract' : 'service-contract', id: serviceContractId };
  const serviceJobId = str(m.serviceJobId);
  if (serviceJobId) {
    const offerId = str(m.offerId);
    if (m.kind === 'SERVICE_RATE' && offerId) return { screen: 'rate-provider', id: offerId, extra: { jobId: serviceJobId } };
    return { screen: 'service-job', id: serviceJobId };
  }
  const serviceProviderId = str(m.serviceProviderId);
  if (serviceProviderId) return { screen: 'provider-profile', id: serviceProviderId, ...(m.kind === 'SERVICE_RATE' ? { extra: { rate: '1' } } : {}) };

  const used = usedRoute(m);
  if (used) return used;

  // Tenders (tenders/tenders.util.ts): the owner's screen, or the bidder's (business app / provider web).
  const tenderId = str(m.tenderId);
  if (tenderId) return { screen: m.tenderRole === 'bidder' ? 'tender-bid' : 'tender', id: tenderId };

  const ticketId = str(m.ticketId) ?? idFromLink(n.link, ['/support/']);
  if (ticketId) return { screen: 'support-ticket', id: ticketId };

  // Abandoned cabin design reminder (cabin/cabin-commerce.service.ts): the saved-designs list.
  const cabinDesignId = str(m.cabinDesignId);
  if (cabinDesignId) return { screen: 'cabin-designs', id: cabinDesignId };

  const cabinOrderId = str(m.cabinOrderId) ?? idFromLink(n.link, ['/cabin-orders/']);
  if (cabinOrderId) return { screen: 'cabin-order', id: cabinOrderId };

  const returnId = str(m.returnId);
  if (returnId) return { screen: 'store-return', id: returnId, extra: { returnId } };

  const quoteRequestId = str(m.quoteRequestId);
  if (quoteRequestId) return { screen: 'quote-request', id: quoteRequestId };

  const serviceRequestId = str(m.serviceRequestId) ?? idFromLink(n.link, ['/service-requests/']);
  if (serviceRequestId) return { screen: 'service-request', id: serviceRequestId };

  const maintenanceId = str(m.maintenanceSubscriptionId);
  if (maintenanceId) return { screen: 'maintenance', id: maintenanceId };

  const projectId = str(m.projectId);
  // Montra-managed awarding is retired (projects/managed-awarding.ts): the
  // offers/quotation screen is gone, so an old project-quote notification
  // opens the project (BOM tool + history). quoteId stays as context. The
  // apps still map a legacy 'project-quote' screen to the project too.
  const quoteId = str(m.quoteId);
  if (projectId && quoteId) {
    return { screen: 'project', id: projectId, extra: { projectId, quoteId } };
  }
  if (projectId) return { screen: 'project', id: projectId };

  const partRequestId = str(m.partRequestId);
  if (partRequestId) return { screen: 'request', id: partRequestId };

  const orderId = str(m.orderId);
  if (orderId) return { screen: 'store-order', id: orderId, extra: { orderId } };

  // Wallet credits/debits (wallet.service): a transaction, no order.
  const path = typeof n.link === 'string' ? n.link.split(/[?#]/)[0] : '';
  if (str(m.transactionId) || path === '/wallet' || path.startsWith('/wallet/')) {
    return { screen: 'wallet' };
  }
  return null;
}

function traderRoute(n: RoutableNotification): PushRoute | null {
  const m = meta(n);

  const used = usedRoute(m);
  if (used) return used;

  // Tenders: a trader (or factory) only ever takes part as a bidder (tenders/tenders.util.ts).
  const tenderId = str(m.tenderId) ?? idFromLink(n.link, ['/dashboard/tenders/']);
  if (tenderId) return { screen: 'tender-bid', id: tenderId };

  const ticketId = str(m.ticketId) ?? idFromLink(n.link, ['/dashboard/support/']);
  if (ticketId) return { screen: 'support-ticket', id: ticketId };

  const cabinOrderId = str(m.cabinOrderId) ?? idFromLink(n.link, ['/dashboard/cabin-orders/']);
  if (cabinOrderId) {
    // An expiring offer from the assignment chain (it carries its timeout).
    const isOffer = m.offer === true || m.timeoutAt != null;
    return { screen: isOffer ? 'cabin-offer' : 'cabin-order', id: cabinOrderId };
  }

  const returnId = str(m.returnId);
  if (returnId) return { screen: 'trader-return', id: returnId };

  const projectOrderId = str(m.projectOrderId);
  if (projectOrderId) {
    // The app's project screen (/trader/projects/[id]) is keyed by project id.
    const projectId = str(m.projectId);
    return {
      screen: 'trader-project-order',
      id: projectId ?? projectOrderId,
      extra: { projectOrderId, ...(projectId ? { projectId } : {}) },
    };
  }

  const subOrderId = str(m.subOrderId) ?? idFromLink(n.link, ['/dashboard/sub-orders/']);
  if (subOrderId) return { screen: 'trader-order', id: subOrderId };

  const partRequestId = str(m.partRequestId);
  if (partRequestId) return { screen: 'trader-request', id: partRequestId };

  // Open-market subscription (profit switch, open-market/market-subscriptions.service.ts).
  if (str(m.marketSubscriptionId)) return { screen: 'market-plan' };

  return null;
}

/** The deep-link route for a notification, or null when no screen fits (the app opens its default). */
export function pushRouteFor(n: RoutableNotification, audience: PushAudience): PushRoute | null {
  return audience === 'trader' ? traderRoute(n) : customerRoute(n);
}

/** Push `data` for a notification: `{ screen, id, ...extra, notificationId }` (screen/id only when routed). */
export function pushDataFor(
  n: RoutableNotification & { id?: string | null },
  audience: PushAudience,
): Record<string, string> {
  const route = pushRouteFor(n, audience);
  const data: Record<string, string> = {};
  if (route) {
    Object.assign(data, route.extra ?? {});
    data.screen = route.screen;
    if (route.id) data.id = route.id;
  }
  if (n.id) data.notificationId = n.id;
  return data;
}
