/**
 * In-app notifications carry a *web* path (`link`) and metadata. Map the
 * ones this app has screens for; never open the web path itself.
 * Backend: open-market.service.ts (PART_OFFER_RECEIVED → /market/requests/:id,
 * metadata.partRequestId) and verification.service.ts (/profile/verification).
 * v10: «اشتريت؟» (metadata.action 'deal', with or without a reveal) opens the
 * deal sheet; store / cabin orders (incl. PAYMENT_DUE reminders), wallet
 * withdrawals (kind WALLET_WITHDRAWAL), returns and support tickets open
 * their screens. CABIN_REFUND_DUE is an admin-only notice (never in this inbox).
 */

import type { Href } from 'expo-router';
import type { AppNotification } from '@montra/core';

export function notificationTarget(n: AppNotification): Href | null {
  const meta = n.metadata ?? {};
  const requestId =
    typeof meta.partRequestId === 'string'
      ? meta.partRequestId
      : n.link?.match(/^\/market\/requests\/([^/?#]+)/)?.[1] ?? null;
  if (requestId && n.type !== 'PART_REQUEST_NEW') {
    return { pathname: '/request/[id]', params: meta.action === 'deal' ? { id: requestId, deal: '1' } : { id: requestId } } as Href;
  }
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
  const cabinOrderId = s(meta.cabinOrderId);
  if (cabinOrderId) return { pathname: '/project/cabin-orders/[id]', params: { id: cabinOrderId } } as Href;
  const returnId = s(meta.returnId);
  if (returnId) return { pathname: '/shop/returns/[id]', params: { id: returnId } } as Href;
  const orderId = s(meta.orderId);
  if (orderId) return { pathname: '/shop/orders/[id]', params: { id: orderId } } as Href;
  if (meta.kind === 'WALLET_WITHDRAWAL' || s(meta.withdrawalId)) return { pathname: '/shop/wallet', params: { tab: 'withdrawals' } } as Href;
  if (s(meta.transactionId) || n.link === '/wallet' || n.link === '/account/wallet') return '/shop/wallet' as Href;
  const ticketId = s(meta.ticketId);
  if (ticketId) return { pathname: '/support/[id]', params: { id: ticketId } } as Href;
  if (n.type === 'PRO_VERIFICATION_REVIEWED' || n.link === '/profile/verification') {
    return '/settings/verification' as Href;
  }
  // Tenders (owner), services and the used market: storefront paths in `link`.
  const full = (n.link ?? '').replace(/^https?:\/\/[^/]+/i, '');
  const path = full.split(/[?#]/)[0].replace(/\/+$/, '');
  // No URLSearchParams: older React Native polyfills leave get() unimplemented.
  const rateParam = /[?&]rate=([^&#]+)/.exec(full)?.[1];
  const rate = rateParam ? decodeURIComponent(rateParam) : null;
  let m: RegExpExecArray | null;
  if ((m = /^\/tenders\/([^/]+)$/.exec(path)) && m[1] !== 'new') return { pathname: '/tender/[id]', params: { id: m[1] } } as Href;
  if ((m = /^\/technicians\/jobs\/([^/]+)$/.exec(path))) {
    return { pathname: '/technicians/jobs/[id]', params: rate ? { id: m[1], rate } : { id: m[1] } } as Href;
  }
  if ((m = /^\/technicians\/([^/]+)$/.exec(path)) && m[1] !== 'jobs' && m[1] !== 'request') {
    return { pathname: '/technicians/[id]', params: rate ? { id: m[1], rate: '1' } : { id: m[1] } } as Href;
  }
  // «حسابي كمقدّم خدمة»: provider dashboard paths (/provider/…), as sent to providers by the backend.
  if ((m = /^\/provider\/jobs\/([^/]+)$/.exec(path))) return { pathname: '/provider/job/[id]', params: { id: m[1] } } as Href;
  if ((m = /^\/provider\/tenders\/([^/]+)$/.exec(path))) return { pathname: '/provider/tenders/[id]', params: { id: m[1] } } as Href;
  if ((m = /^\/provider\/contracts\/([^/]+)$/.exec(path)) && m[1] !== 'new') return { pathname: '/provider/contract/[id]', params: { id: m[1] } } as Href;
  if (path === '/provider/subscription') return '/provider/subscription' as Href;
  if (path === '/provider/jobs' || path === '/provider') return '/provider' as Href;
  if (path === '/used/contacts') return '/used/contacts' as Href;
  if ((m = /^\/used\/wanted\/([^/]+)$/.exec(path)) && m[1] !== 'new') return { pathname: '/used/wanted/[id]', params: { id: m[1] } } as Href;
  if ((m = /^\/used\/([^/]+)$/.exec(path)) && !['new', 'mine', 'favorites', 'contacts', 'wanted'].includes(m[1])) {
    return { pathname: '/used/[id]', params: { id: m[1] } } as Href;
  }
  return null;
}
