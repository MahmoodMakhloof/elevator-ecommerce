/** OWNER: agent "business-trader". Market inbox/offers, orders, products, item requests, projects RFQ, returns. */
import type { Messages } from '@montra/core';

export const trader = {
  screens: {
    request: 'Part request',
    marketSettings: 'Request settings',
    order: 'Order details',
    subOrder: 'Sub-order details',
    product: 'Product',
    newProduct: 'New product',
    itemRequests: 'Item requests',
    newItemRequest: 'Request a new item',
    projects: 'Project RFQs',
    project: 'Project details',
    returns: 'Returns',
    return: 'Return details',
  },
} satisfies Messages;
