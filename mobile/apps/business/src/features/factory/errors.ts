/**
 * OWNER: agent "business-factory-shared".
 * Friendly text for the factory's failed actions. The backend answers in English
 * (cabin-assignment.service.ts): 400 "offer has expired", 409 for "can't take
 * work now" (dues, capacity, pricing off, inactive, no longer available).
 */

import { apiErrorMessage, isApiError, type TFunction } from '@montra/core';

export function acceptErrorMessage(err: unknown, t: TFunction): string {
  if (isApiError(err)) {
    const msg = err.message ?? '';
    if (err.status === 400 && /expired/i.test(msg)) return t('factory.offers.expiredError');
    if (err.status === 409) {
      if (/unpaid|dues|blocked/i.test(msg)) return t('factory.offers.blockedDues');
      if (/capacity/i.test(msg)) return t('factory.offers.atCapacity');
      if (/pricing is switched off|pricing/i.test(msg)) return t('factory.offers.pricingOff');
      if (/not active/i.test(msg)) return t('factory.offers.accountInactive');
      if (/no longer available/i.test(msg)) return t('factory.offers.noLongerAvailable');
    }
    if (err.status === 404) return t('factory.offers.noLongerAvailable');
  }
  return apiErrorMessage(err, t('common.errors.generic'));
}

/** Status update failures: the deposit gate (400) and a concurrent change (409) get their own text. */
export function statusErrorMessage(err: unknown, t: TFunction): string {
  if (isApiError(err)) {
    if (err.status === 400 && /deposit/i.test(err.message)) return t('factory.detail.depositGate');
    if (err.status === 409 || (err.status === 400 && /Invalid status transition/i.test(err.message))) return t('factory.detail.statusConflict');
  }
  return apiErrorMessage(err, t('common.errors.generic'));
}
