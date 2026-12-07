/**
 * OWNER: agent "business-factory-shared".
 * In-app notifications carry the trader portal's web path in `link`
 * ("/dashboard/cabin-orders/<id>"). Map the ones the app has screens for;
 * everything else just gets marked read (never open web paths in-app).
 * Routes in app/trader/** belong to the trader agent and follow the contract
 * in mobile/AGENTS.md §2.
 * v10: `/dashboard/market/settings` → trader/market-settings (it used to be read
 * as a request id); «هل تمت الصفقة؟» (metadata.action 'trader-deal') opens the
 * request with the trader's deal sheet (`deal=1`).
 */

import type { Href } from 'expo-router';
import type { BusinessMode } from '@montra/core';

const UUIDISH = '([A-Za-z0-9-]+)';

export function notificationTarget(
  link: string | null | undefined,
  mode: BusinessMode | null,
  meta?: Record<string, unknown> | null,
): Href | null {
  if (!link) return null;
  // Absolute portal links ("https://trader.montralift.com/dashboard/…") → path only.
  const path = link.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0].replace(/\/+$/, '');
  const match = (re: string) => new RegExp(`^${re}$`).exec(path);
  let m: RegExpExecArray | null;

  if ((m = match(`/dashboard/cabin-orders/${UUIDISH}`)) && mode === 'factory') {
    return { pathname: '/factory/cabin-orders/[id]', params: { id: m[1] } } as Href;
  }
  if ((m = match(`/dashboard/support/${UUIDISH}`))) {
    return { pathname: '/account/support/[id]', params: { id: m[1] } } as Href;
  }
  if (path === '/dashboard/inbox') return (mode === 'factory' ? '/(factory)/inbox' : '/(trader)/inbox') as Href;
  if (path === '/dashboard/balance') return (mode === 'factory' ? '/(factory)/finance' : '/(trader)/finance') as Href;
  if (path === '/dashboard/settings') return '/account/settings' as Href;
  if (path === '/dashboard/support') return '/account/support' as Href;
  if (path === '/dashboard/cabin-catalog' && mode === 'factory') return '/(factory)/catalog' as Href;

  // Used market (storefront paths, any mode): same screens in every mode.
  if (mode && mode !== 'unsupported') {
    if (path === '/used/contacts') return '/used/contacts' as Href;
    if ((m = match(`/used/wanted/${UUIDISH}`))) return { pathname: '/used/wanted/[id]', params: { id: m[1] } } as Href;
    if ((m = match(`/used/${UUIDISH}`))) return { pathname: '/used/[id]', params: { id: m[1] } } as Href;
  }
  // Tenders (bidder notices link to the web bidder page): traders bid here (companies bid in the customer app).
  if (mode === 'trader') {
    if ((m = match(`/provider/tenders/${UUIDISH}`)) || (m = match(`/dashboard/tenders/${UUIDISH}`))) {
      return { pathname: '/tenders/[id]', params: { id: m[1] } } as Href;
    }
  }

  if (mode !== 'trader') return null;
  if ((m = match(`/dashboard/orders/${UUIDISH}`))) return { pathname: '/trader/orders/[id]', params: { id: m[1] } } as Href;
  if ((m = match(`/dashboard/sub-orders/${UUIDISH}`))) return { pathname: '/trader/orders/[id]', params: { id: m[1] } } as Href;
  if ((m = match(`/dashboard/returns/${UUIDISH}`))) return { pathname: '/trader/returns/[id]', params: { id: m[1] } } as Href;
  if (path === '/dashboard/market/settings') return '/trader/market-settings' as Href;
  if ((m = match(`/dashboard/market/${UUIDISH}`))) {
    const deal = meta?.action === 'trader-deal';
    return { pathname: '/trader/request/[id]', params: deal ? { id: m[1], deal: '1' } : { id: m[1] } } as Href;
  }
  if (path === '/dashboard/orders') return '/trader/orders' as Href;
  if (path.startsWith('/dashboard/listings')) return '/(trader)/products' as Href;
  if (path === '/dashboard/item-requests') return '/trader/item-requests' as Href;
  if (path === '/dashboard/market') return '/trader/market' as Href;
  return null;
}
