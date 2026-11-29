/** In-app notification inbox. Backend: backend/src/notifications/notifications.controller.ts */

import { http } from './http';
import type { IsoDate } from './types';

export type NotificationType =
  | 'ORDER_CREATED'
  | 'ORDER_STATUS_CHANGED'
  | 'ORDER_CANCELLED'
  | 'SUPPORT_TICKET_CREATED'
  | 'SUPPORT_TICKET_UPDATED'
  | 'PRODUCT_LOW_STOCK'
  | 'PAYMENT_RECEIVED'
  | 'SYSTEM_ALERT'
  | 'RETURN_REQUESTED'
  | 'RETURN_STATUS_UPDATED'
  | 'ITEM_REQUEST_SUBMITTED'
  | 'ITEM_REQUEST_REVIEWED'
  | 'LISTING_PRICE_FLAGGED'
  | 'SERVICE_REQUEST_CREATED'
  | 'SERVICE_REQUEST_UPDATED'
  | 'PARTNER_APPLICATION_SUBMITTED'
  | 'QUOTE_REQUEST_SUBMITTED'
  | 'QUOTE_REQUEST_ANSWERED'
  | 'PART_REQUEST_NEW'
  | 'PART_OFFER_RECEIVED'
  | 'PRO_VERIFICATION_SUBMITTED'
  | 'PRO_VERIFICATION_REVIEWED';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  /**
   * Web path of the related page (e.g. "/market/requests/<id>"). Apps map it
   * to their own routes; never open it as-is.
   */
  link: string | null;
  read: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: IsoDate;
  readAt: IsoDate | null;
}

/** Newest first, at most 100. */
export function listNotifications(opts: { unreadOnly?: boolean } = {}): Promise<AppNotification[]> {
  return http.get('/notifications', opts.unreadOnly ? { unreadOnly: true } : undefined);
}

export function unreadCount(): Promise<{ count: number }> {
  return http.get('/notifications/unread-count');
}

/** `count` = rows changed (1, or 0 if already read / not yours) — not the unread total. */
export function markRead(id: string): Promise<{ count: number }> {
  return http.patch(`/notifications/${id}/read`);
}

/** `count` = rows changed. */
export function markAllRead(): Promise<{ count: number }> {
  return http.patch('/notifications/mark-all-read');
}
