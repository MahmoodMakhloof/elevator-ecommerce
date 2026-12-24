import { EVENT_CATALOGUE } from '../../analytics/event-catalogue';

/**
 * Which usage events and notifications are about an account's own things.
 *
 * An event names its user, but not always: an offer sent or an order paid is
 * recorded without one, and a browser sends events before its owner signs in.
 * So events are matched three ways: by user, by the request / job / tender /
 * listing / order in their props (this file), and by device (footprint.ts).
 *
 * Pure module: no Nest, no database.
 */

/** An id in an event's props, and the models it may belong to. */
export interface EventRef {
  names: string[];
  prop: string;
  models: string[];
  /** `deal.answered` keeps the id of three different things, told apart by its market. */
  market?: string;
}

const PROP_MODEL: Record<string, string | ((event: string) => string)> = {
  requestId: 'PartRequest',
  offerId: (event) => (event.startsWith('services.') ? 'ServiceJobOffer' : 'PartOffer'),
  jobId: 'ServiceJob',
  tenderId: 'Tender',
  listingId: 'UsedListing',
  orderId: 'Order',
  providerId: 'ServiceProviderProfile',
};

/** Ids that never say whose the event is: catalogue items, a batch, and the answers handled below. */
export const NEUTRAL_PROPS = ['itemId', 'storeItemId', 'batchId', 'refId'];

export const EVENT_REFS: readonly EventRef[] = [
  ...Object.entries(PROP_MODEL).flatMap(([prop, model]) => {
    const byModel = new Map<string, string[]>();
    for (const [name, spec] of Object.entries(EVENT_CATALOGUE)) {
      if (!(prop in spec.props)) continue;
      const m = typeof model === 'string' ? model : model(name);
      byModel.set(m, [...(byModel.get(m) ?? []), name]);
    }
    return [...byModel].map(([m, names]) => ({ names, prop, models: [m] }));
  }),
  { names: ['deal.answered'], prop: 'refId', market: 'OPEN', models: ['PartRequest'] },
  { names: ['deal.answered'], prop: 'refId', market: 'USED', models: ['UsedListing'] },
  { names: ['deal.answered'], prop: 'refId', market: 'SERVICES', models: ['ServiceJob', 'ServiceContactReveal'] },
];

/** Ids in a notification's metadata: once the thing is gone, its notice only opens an empty page. */
export const NOTICE_REFS: Readonly<Record<string, string>> = {
  partRequestId: 'PartRequest',
  serviceJobId: 'ServiceJob',
  providerJobId: 'ServiceJob',
  tenderId: 'Tender',
  usedListingId: 'UsedListing',
  usedWantedId: 'UsedWantedAd',
  verificationId: 'CustomerVerification',
  partnerApplicationId: 'PartnerApplication',
  orderId: 'Order',
};
