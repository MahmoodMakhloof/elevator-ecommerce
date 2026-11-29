import { apiErrorMessage, isApiError, type TFunction } from '@montra/core';

/**
 * Toast text for a failed mutation. A 409 means someone (admin, customer,
 * another device) moved the record meanwhile — say so, and the caller
 * reloads, instead of showing the raw server sentence.
 */
export function actionErrorMessage(err: unknown, t: TFunction, forbiddenKey?: string): string {
  if (isApiError(err)) {
    if (err.status === 409) return t('trader.common.changedMeanwhile');
    if (err.status === 403 && forbiddenKey) return t(forbiddenKey);
  }
  return apiErrorMessage(err, t('trader.common.actionFailed'));
}

export function isConflict(err: unknown): boolean {
  return isApiError(err) && err.status === 409;
}
