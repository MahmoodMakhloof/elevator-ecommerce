/** OWNER: agent "business-trader". Market inbox/offers, orders, products, item requests, projects RFQ, returns. */
import type { Messages } from '@montra/core';

export const trader = {
  screens: {
    request: 'طلب قطعة',
    marketSettings: 'إعدادات الطلبات',
    order: 'تفاصيل الطلب',
    subOrder: 'تفاصيل الطلب الفرعي',
    product: 'المنتج',
    newProduct: 'منتج جديد',
    itemRequests: 'طلبات إضافة الأصناف',
    newItemRequest: 'طلب إضافة صنف',
    projects: 'طلبات تسعير المشاريع',
    project: 'تفاصيل المشروع',
    returns: 'المرتجعات',
    return: 'تفاصيل المرتجع',
  },
} satisfies Messages;
