/**
 * OWNER: foundation. Maps push `data.screen` (set by the backend) to routes
 * of this app. Contract: backend/src/notifications/notification-push-route.ts.
 *
 * Routes depend on the account's mode: trader screens (app/trader/**) and
 * factory screens (app/factory/**) live outside the guarded tab groups, so a
 * push for the other mode must not open them. A push without a screen, for
 * the other mode, or with a screen this version does not know opens the
 * notifications screen. Every target exists under app/ (scripts/check-routes.js verifies them).
 */

import type { Href } from 'expo-router';
import { businessModeFor, getSession, type BusinessMode, type NotificationResolver, type PushData } from '@montra/core';
import { memberMode, useMembershipStore } from './membership';

const NOTIFICATIONS = '/account/notifications' as Href;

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
      // «هل تمت الصفقة؟» (market.traderDeal, action 'trader-deal') opens the request with the deal sheet.
      if (data.action === 'trader-deal' && pick(data, 'id')) {
        return { pathname: '/trader/request/[id]', params: { id: pick(data, 'id')!, deal: '1' } } as Href;
      }
      return detail('/trader/request/[id]', pick(data, 'id'), '/trader/market');
    case 'market-chat':
      // A managed-market chat message from a customer: open the conversation.
      return detail('/trader/chat/[id]', pick(data, 'id', 'threadId'), '/trader/chat');
    case 'trader-order':
      // id = sub-order id: a trader's order IS their sub-order.
      return detail('/trader/orders/[id]', pick(data, 'id', 'subOrderId'), '/trader/orders');
    case 'trader-return':
      return detail('/trader/returns/[id]', pick(data, 'id', 'returnId'), '/trader/returns');
    case 'trader-project-order':
      // Project orders are archived (docs/ARCHIVE.md): an old push opens the shop-order list.
      return '/trader/orders' as Href;
    case 'market-plan':
      // Open-market subscription activated / rejected (profit switch).
      return '/trader/market-plan' as Href;
    case 'market-featured':
      // «ظهور مميز» activated / receipt rejected.
      return '/trader/market-featured' as Href;
    case 'market-report':
      // Monthly performance summary: last month's report.
      return '/trader/market-report?period=previous' as Href;
    default:
      return null;
  }
}

function factoryRoute(data: PushData): Href | null {
  switch (data.screen) {
    case 'cabin-offer': // an expiring offer: same screen, it shows the accept/decline actions
    case 'cabin-order':
      return detail('/factory/cabin-orders/[id]', pick(data, 'id', 'cabinOrderId'), '/factory/cabin-orders');
    default:
      return null;
  }
}

// «خدمات» moved to the customer app (docs/SERVICES.md): provider pushes that reach this app
// (same account signed in here) show the "your provider account lives in the customer app" screen.
const PROVIDER_SCREENS = new Set(['provider-job', 'provider-subscription', 'provider-contract']);
const TRADER_SCREENS = new Set(['market-chat', 'trader-request', 'trader-order', 'trader-return', 'trader-project-order', 'market-plan', 'market-featured']);
const FACTORY_SCREENS = new Set(['cabin-offer', 'cabin-order']);

export const resolveNotification: NotificationResolver = (data) => {
  const screen = typeof data.screen === 'string' ? data.screen : '';
  if (screen === 'support-ticket') {
    return detail('/account/support/[id]', pick(data, 'id', 'ticketId'), '/account/support');
  }
  const user = getSession().user;
  const own: BusinessMode | null = user ? businessModeFor(user) : null;
  // A team member's mode follows the business it acts for (membership.ts).
  const active = useMembershipStore.getState().active;
  const mode: BusinessMode | null = own === 'unsupported' && active ? memberMode(active) : own;
  if (mode === 'trader') {
    if (TRADER_SCREENS.has(screen)) return traderRoute(data);
  } else if (mode === 'factory') {
    if (FACTORY_SCREENS.has(screen)) return factoryRoute(data);
  } else if (mode === 'unsupported') {
    if (PROVIDER_SCREENS.has(screen) || screen === 'tender-bid') return '/unsupported' as Href;
  }
  // Tenders (TENDERS): traders bid on SUPPLY tenders, cabin factories on cabin design requests
  // for quotes (companies bid in the customer app).
  if (screen === 'tender-bid' && (mode === 'trader' || mode === 'factory')) {
    return detail('/tenders/[id]', pick(data, 'id', 'tenderId'), '/tenders');
  }
  // Used market (USED-MARKET): the same screens in every mode (any account buys and sells).
  if (mode && mode !== 'unsupported') {
    if (screen === 'used-listing') return detail('/used/[id]', pick(data, 'id', 'listingId'), '/used');
    if (screen === 'used-wanted') return detail('/used/wanted/[id]', pick(data, 'id', 'wantedId'), '/used/wanted');
    if (screen === 'used-contacts') return '/used/contacts' as Href;
  }
  // No screen, an unknown one, or the other mode's (role changed, shared device…): the inbox.
  return mode === 'unsupported' ? null : NOTIFICATIONS;
};
