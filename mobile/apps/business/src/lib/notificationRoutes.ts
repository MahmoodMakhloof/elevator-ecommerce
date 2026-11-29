/**
 * OWNER: foundation. Maps push `data.screen` (set by the backend) to routes
 * of this app. Request new entries via mobile/CHANGE_REQUESTS.md.
 */

import type { Href } from 'expo-router';
import type { NotificationResolver } from '@montra/core';

export const resolveNotification: NotificationResolver = (data) => {
  switch (data.screen) {
    case 'trader-request':
      return (data.id ? { pathname: '/trader/request/[id]', params: { id: data.id } } : '/(trader)/market') as Href;
    default:
      return null;
  }
};
