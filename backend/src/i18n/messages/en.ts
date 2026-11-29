import type { MessageKey } from './ar';

export const en: Partial<Record<MessageKey, string>> = {
  'market.newRequest.title': 'New part request',
  'market.newRequest.body': '{title} — {place}',
  'market.newOffer.title': 'You got a new offer',
  'market.newOffer.body': '{title} — from {price}',
  'market.newOffer.bodyMany': '{title} — {count} prices, from {price}',
  'market.traderReminder.title': 'A customer is still waiting for your price',
  'market.rate.title': 'Did you buy from {name}?',
  'market.rate.body': 'Rate the trader and help others choose',
  'market.stale.title': 'Part request without offers',
  'market.stale.body': '{reference} — {title} (sent to {count} traders)',
  'verification.submitted.title': 'New verification request',
  'verification.submitted.body': '{name} — {type}',
  'verification.approved.title': 'Your account is verified',
  'verification.approved.body': 'Traders will see you as a verified {type}.',
  'verification.rejected.title': 'Verification not approved',
  'verification.rejected.body': '{reason}',
  'pro.TECHNICIAN': 'technician',
  'pro.COMPANY': 'company',
};
