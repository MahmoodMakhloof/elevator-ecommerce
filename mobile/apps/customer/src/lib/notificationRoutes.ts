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
      // «هل اشتريت؟» (market.deal, action 'deal') opens the request with the T-Deal sheet.
      if (data.action === 'deal' && pick(data, 'id', 'requestId')) {
        return { pathname: '/request/[id]', params: { id: pick(data, 'id', 'requestId')!, deal: '1' } } as Href;
      }
      return detail('/request/[id]', pick(data, 'id', 'requestId'), '/requests');
    case 'market-chat':
      // A managed-market chat message: open the conversation.
      return detail('/chat/[id]', pick(data, 'id', 'threadId'), '/chat');
    case 'rate-offer':
      // `id` is the offer; its request page opens the rating sheet for it.
      return (data.requestId
        ? { pathname: '/request/[id]', params: { id: data.requestId, rate: data.id ?? '' } }
        : '/requests') as Href;
    case 'verification':
      return '/settings/verification' as Href;

    // Services (PROVIDERS): «اطلب فني» jobs and the technicians directory.
    // «حسابي كمقدّم خدمة» (the provider side lives here since phase 3): provider-job / -subscription / -contract.
    case 'service-job':
      return detail('/technicians/jobs/[id]', pick(data, 'id', 'jobId'), '/technicians/jobs');
    case 'rate-provider': {
      // `id` is the offer; its job page highlights it and shows the rating box.
      const jobId = str(data.jobId);
      return (jobId ? { pathname: '/technicians/jobs/[id]', params: { id: jobId, rate: data.id ?? '' } } : '/technicians/jobs') as Href;
    }
    case 'provider-job':
      return detail('/provider/job/[id]', pick(data, 'id', 'jobId'), '/provider');
    case 'provider-instant':
      // «فني فوري»: an instant job offered to / assigned to me.
      return detail('/provider/instant/[id]', pick(data, 'id', 'jobId'), '/provider');
    case 'provider-subscription':
      return '/provider/subscription' as Href;
    case 'provider-contract':
      return detail('/provider/contract/[id]', pick(data, 'id'), '/provider/contracts');
    case 'tender-bid':
      // A verified company invited to / bidding on a tender.
      return detail('/provider/tenders/[id]', pick(data, 'id', 'tenderId'), '/provider/tenders');
    case 'provider-profile':
      return detail('/technicians/[id]', pick(data, 'id'), '/technicians');
    // Maintenance contracts (COMPLETE-SERVICES): «عقودي».
    case 'service-contract':
      return detail('/technicians/contracts/[id]', pick(data, 'id'), '/technicians/contracts');

    // Used market (USED-MARKET, سوق المستعمل): listing (buyer or seller), wanted ad, contacts (rate the seller).
    case 'used-listing':
      return detail('/used/[id]', pick(data, 'id', 'listingId'), '/used');
    case 'used-wanted':
      return detail('/used/wanted/[id]', pick(data, 'id', 'wantedId'), '/used/wanted');
    case 'used-contacts':
      return '/used/contacts' as Href;

    // Tenders (TENDERS): the owner's tender. Bidder pushes (tender-bid) open the provider area, see above.
    case 'tender':
      return detail('/tender/[id]', pick(data, 'id', 'tenderId'), '/tender');

    // Store
    case 'store-order':
      return detail('/shop/orders/[id]', pick(data, 'id', 'orderId'), '/shop/orders');
    case 'store-return':
      return detail('/shop/returns/[id]', pick(data, 'id', 'returnId'), '/shop/returns');
    case 'wallet':
      // «سحب الرصيد» answers carry tab: 'withdrawals' (+ withdrawalId); plain wallet pushes open the history.
      return (str(data.tab) ? { pathname: '/shop/wallet', params: { tab: str(data.tab)!, ...(pick(data, 'withdrawalId', 'id') ? { withdrawalId: pick(data, 'withdrawalId', 'id')! } : {}) } } : '/shop/wallet') as Href;

    // Projects and services
    case 'project':
      return detail('/project/[id]', pick(data, 'id', 'projectId'), '/project/list');
    case 'project-quote':
      // Legacy pushes of the removed Montra-managed awarding (docs/ARCHIVE.md): open the project.
      return detail('/project/[id]', pick(data, 'projectId', 'id'), '/project/list');
    case 'service-request':
      return detail('/project/services/[id]', pick(data, 'id', 'serviceRequestId'), '/project/services');
    case 'maintenance':
      return detail('/project/maintenance/[id]', pick(data, 'id', 'maintenanceSubscriptionId'), '/project/services');
    case 'cabin-order':
      return detail('/project/cabin-orders/[id]', pick(data, 'id', 'cabinOrderId'), '/project/cabin-orders');
    case 'cabin-designs':
      // Abandoned-design reminder: the designs tab («اطلب الآن» / «اطلب عروض من مصانع»).
      return { pathname: '/project/cabin-orders', params: { tab: 'designs' } } as Href;

    case 'support-ticket':
      return detail('/support/[id]', pick(data, 'id', 'ticketId'), '/support');
    default:
      return '/inbox' as Href;
  }
};
