/** OWNER: stream "ui-flows". Premium pass of the flows: order, tenders, request, provider jobs. */
import type { Messages } from '@montra/core';

export const flows = {
  floors: {
    order: { placed: 'Placed', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered' },
    tender: { draft: 'Draft', published: 'Published', bids: 'Bids', award: 'Award', rating: 'Rating' },
    job: { request: 'Request', offers: 'Offers', contact: 'Contact', work: 'Work', rating: 'Rating' },
  },
  order: {
    placedOn: 'Placed {date}',
    shipmentsSub: 'Shipments: {n}',
    shipmentsPreparing: 'Preparing your shipment',
    addressTitle: 'Delivery address',
    returnsSub: 'Return requests: {n}',
    invoiceSub: 'View and share',
    help: 'Help',
    helpSub: 'Contact Montra support about this order',
    track: 'Track the shipment',
    totalNote: 'Items only, VAT included',
  },
  tender: {
    closesIn: 'Closes in',
    closed: 'Bidding has closed',
    bids: { one: '1 bid', other: '{count} bids' },
    lowest: 'Lowest price',
    award: 'Award',
    bidSheet: 'Bid details',
    total: 'Total',
  },
  common: {
    details: 'Details',
    viewProfile: 'View profile',
  },
} satisfies Messages;
