/** OWNER: agent "customer-market". Open-market requests, offers, contact, rating, verification. */
import type { Messages } from '@montra/core';

export const market = {
  screens: {
    newRequest: 'Request a part',
    request: 'Request details',
    offer: 'Offer details',
    verification: 'Account verification',
    notifications: 'Notifications',
  },
} satisfies Messages;
