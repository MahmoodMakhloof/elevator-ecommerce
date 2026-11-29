/**
 * In-app notifications carry a *web* path (`link`) and metadata. Map the
 * ones this app has screens for; never open the web path itself.
 * Backend: open-market.service.ts (PART_OFFER_RECEIVED → /market/requests/:id,
 * metadata.partRequestId) and verification.service.ts (/profile/verification).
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
    return { pathname: '/request/[id]', params: { id: requestId } } as Href;
  }
  if (n.type === 'PRO_VERIFICATION_REVIEWED' || n.link === '/profile/verification') {
    return '/settings/verification' as Href;
  }
  return null;
}
