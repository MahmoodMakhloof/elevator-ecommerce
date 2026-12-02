/**
 * OWNER: foundation. Maps push `data.screen` (set by the backend) to routes
 * of this app. Contract: backend/src/notifications/notification-push-route.ts.
 *
 * Routes depend on the account's mode: trader screens (app/trader/**) and
 * factory screens (app/factory/**) live outside the guarded tab groups, so a
 * push for the other mode must not open them. A push without a screen, for
 * the other mode, or with a screen this version does not know opens the
 * notifications inbox. Every target exists under app/ (scripts/check-routes.js verifies them).
 */

import type { Href } from 'expo-router';
import { businessModeFor, getSession, type BusinessMode, type NotificationResolver, type PushData } from '@montra/core';

const INBOX = '/account/notifications' as Href;

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}

function pick(data: PushData, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = str(data[k]);
    if (v) return v;
  }
  return null;
}

function detail(pathname: string, id: string | null, fallback: string): Href {
  return (id ? { pathname, params: { id } } : fallback) as Href;
}

function traderRoute(data: PushData): Href | null {
  switch (data.screen) {
    case 'trader-request':
      return detail('/trader/request/[id]', pick(data, 'id'), '/(trader)/market');
    case 'trader-order':
      // id = sub-order id: a trader's order IS their sub-order.
      return detail('/trader/orders/[id]', pick(data, 'id', 'subOrderId'), '/(trader)/orders');
    case 'trader-return':
      return detail('/trader/returns/[id]', pick(data, 'id', 'returnId'), '/trader/returns');
    case 'trader-project-order': {
      // The screen is keyed by PROJECT id. The backend falls back to the
      // project-order id in `id` when it lacks the project id; then the list is safer.
      const projectId = str(data.projectId) ?? (str(data.projectOrderId) ? null : str(data.id));
      return detail('/trader/projects/[id]', projectId, '/trader/projects');
    }
    case 'market-plan':
      // Open-market subscription activated / rejected (profit switch).
      return '/trader/market-plan' as Href;
    default:
      return null;
  }
}

function factoryRoute(data: PushData): Href | null {
  switch (data.screen) {
    case 'cabin-offer': // an expiring offer: same screen, it shows the accept/decline actions
    case 'cabin-order':
      return detail('/factory/cabin-orders/[id]', pick(data, 'id', 'cabinOrderId'), '/(factory)/cabin-orders');
    default:
      return null;
  }
}

/** «خدمات» mode (PROVIDERS): a verified technician/company. */
function providerRoute(data: PushData): Href | null {
  switch (data.screen) {
    case 'provider-job':
      return detail('/provider/job/[id]', pick(data, 'id', 'jobId'), '/(provider)/jobs');
    case 'provider-subscription':
      return '/provider/subscription' as Href;
    case 'provider-contract':
      return detail('/provider/contract/[id]', pick(data, 'id'), '/provider/contracts');
    default:
      return null;
  }
}

const PROVIDER_SCREENS = new Set(['provider-job', 'provider-subscription', 'provider-contract']);
const TRADER_SCREENS = new Set(['trader-request', 'trader-order', 'trader-return', 'trader-project-order', 'market-plan']);
const FACTORY_SCREENS = new Set(['cabin-offer', 'cabin-order']);

export const resolveNotification: NotificationResolver = (data) => {
  const screen = typeof data.screen === 'string' ? data.screen : '';
  if (screen === 'support-ticket') {
    return detail('/account/support/[id]', pick(data, 'id', 'ticketId'), '/account/support');
  }
  const user = getSession().user;
  const mode: BusinessMode | null = user ? businessModeFor(user) : null;
  if (mode === 'trader') {
    if (TRADER_SCREENS.has(screen)) return traderRoute(data);
  } else if (mode === 'factory') {
    if (FACTORY_SCREENS.has(screen)) return factoryRoute(data);
  } else if (mode === 'provider') {
    if (PROVIDER_SCREENS.has(screen)) return providerRoute(data);
  }
  // Tenders (TENDERS): companies bid in provider mode, traders in trader mode (SUPPLY tenders).
  if (screen === 'tender-bid' && (mode === 'provider' || mode === 'trader')) {
    return detail('/tenders/[id]', pick(data, 'id', 'tenderId'), '/tenders');
  }
  // Used market (USED-MARKET): the same screens in every mode (any account buys and sells).
  if (mode && mode !== 'unsupported') {
    if (screen === 'used-listing') return detail('/used/[id]', pick(data, 'id', 'listingId'), '/used');
    if (screen === 'used-wanted') return detail('/used/wanted/[id]', pick(data, 'id', 'wantedId'), '/used/wanted');
    if (screen === 'used-contacts') return '/used/contacts' as Href;
  }
  // No screen, an unknown one, or the other mode's (role changed, shared device…): the inbox.
  return mode === 'unsupported' ? null : INBOX;
};
