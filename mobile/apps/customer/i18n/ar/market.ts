/** OWNER: agent "customer-market". Open-market requests, offers, contact, rating, verification. */
import type { Messages } from '@montra/core';

export const market = {
  screens: {
    newRequest: 'طلب قطعة',
    request: 'تفاصيل الطلب',
    offer: 'تفاصيل العرض',
    verification: 'توثيق الحساب',
    notifications: 'الإشعارات',
  },
} satisfies Messages;
