/** OWNER: agent "customer-store". Catalog, cart, checkout, orders, returns, wallet, loyalty. */
import type { Messages } from '@montra/core';

export const store = {
  screens: {
    search: 'Search',
    category: 'Category',
    item: 'Product details',
    brands: 'Brands',
    brand: 'Brand',
    cart: 'Cart',
    checkout: 'Checkout',
    orders: 'Orders',
    order: 'Order details',
    returns: 'Returns',
    newReturn: 'Return request',
    wallet: 'Wallet',
    loyalty: 'Points & rewards',
  },
} satisfies Messages;
