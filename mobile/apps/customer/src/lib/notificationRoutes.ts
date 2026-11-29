/**
 * OWNER: foundation. Maps push `data.screen` (set by the backend) to routes
 * of this app. A feature that adds a push type requests an entry here via
 * mobile/CHANGE_REQUESTS.md.
 */

import type { Href } from 'expo-router';
import type { NotificationResolver } from '@montra/core';

export const resolveNotification: NotificationResolver = (data) => {
  switch (data.screen) {
    case 'request':
      return (data.id ? { pathname: '/request/[id]', params: { id: data.id } } : '/requests') as Href;
    case 'rate-offer':
      // `id` is the offer; its request page opens the rating sheet for it.
      return (data.requestId
        ? { pathname: '/request/[id]', params: { id: data.requestId, rate: data.id ?? '' } }
        : '/requests') as Href;
    case 'verification':
      return '/settings/verification' as Href;
    default:
      return null;
  }
};
