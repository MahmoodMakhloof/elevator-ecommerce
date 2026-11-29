/**
 * OWNER: foundation. Maps push `data.screen` (set by the backend) to routes
 * of this app. Contract: backend/src/notifications/notification-push-route.ts
 * (`id` is always the id the route needs; some screens repeat it under a
 * descriptive key such as `orderId`, read here as a fallback).
 *
 * Every target below exists under app/ (scripts/check-routes.js verifies the
 * literal pathnames). A push without a screen, or with one this version does
 * not know, opens the notifications inbox (it lists the same notification).
 */

import type { Href } from 'expo-router';
import type { NotificationResolver, PushData } from '@montra/core';

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}

/** First non-empty string among `data[key]` for the given keys. */
function pick(data: PushData, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = str(data[k]);
    if (v) return v;
  }
  return null;
}

/** Detail route when there is an id, else the list it belongs to. */
function detail(pathname: string, id: string | null, fallback: string): Href {
  return (id ? { pathname, params: { id } } : fallback) as Href;
}

export const resolveNotification: NotificationResolver = (data) => {
  switch (data.screen) {
    // Open market
    case 'request':
      return detail('/request/[id]', pick(data, 'id', 'requestId'), '/requests');
    case 'rate-offer':
      // `id` is the offer; its request page opens the rating sheet for it.
      return (data.requestId
        ? { pathname: '/request/[id]', params: { id: data.requestId, rate: data.id ?? '' } }
        : '/requests') as Href;
    case 'verification':
      return '/settings/verification' as Href;

    // Store
    case 'store-order':
      return detail('/shop/orders/[id]', pick(data, 'id', 'orderId'), '/shop/orders');
    case 'store-return':
      return detail('/shop/returns/[id]', pick(data, 'id', 'returnId'), '/shop/returns');
    case 'wallet':
      return '/shop/wallet' as Href;

    // Projects and services
    case 'project':
      return detail('/project/[id]', pick(data, 'id', 'projectId'), '/project/list');
    case 'project-quote': {
      const id = pick(data, 'projectId', 'id');
      return (id ? { pathname: '/project/[id]/offers', params: { id } } : '/project/list') as Href;
    }
    case 'quote-request':
      // A signed-in owner opens it by id; guests track by reference + phone from the list screen.
      return detail('/project/quotes/[id]', pick(data, 'id', 'quoteRequestId'), '/project/quotes');
    case 'service-request':
      return detail('/project/services/[id]', pick(data, 'id', 'serviceRequestId'), '/project/services');
    case 'maintenance':
      return detail('/project/maintenance/[id]', pick(data, 'id', 'maintenanceSubscriptionId'), '/project/services');
    case 'cabin-order':
      return detail('/project/cabin-orders/[id]', pick(data, 'id', 'cabinOrderId'), '/project/cabin-orders');

    // The customer app has no support screens: the inbox shows the reply.
    case 'support-ticket':
    default:
      return '/notifications' as Href;
  }
};
