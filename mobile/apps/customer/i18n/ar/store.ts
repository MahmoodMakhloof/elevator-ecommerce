/** OWNER: agent "customer-store". Catalog, cart, checkout, orders, returns, wallet, loyalty. */
import type { Messages } from '@montra/core';

export const store = {
  screens: {
    search: 'البحث',
    category: 'القسم',
    item: 'تفاصيل المنتج',
    brands: 'الماركات',
    brand: 'الماركة',
    cart: 'السلة',
    checkout: 'إتمام الطلب',
    orders: 'طلبات الشراء',
    order: 'تفاصيل الطلب',
    returns: 'المرتجعات',
    newReturn: 'طلب إرجاع',
    wallet: 'المحفظة',
    loyalty: 'النقاط والمكافآت',
  },
} satisfies Messages;
