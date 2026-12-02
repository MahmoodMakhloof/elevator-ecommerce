import { ApiError } from '../api/http';
import type { TFunction } from '../i18n/translate';

/**
 * One mapping from any thrown error to a user-facing sentence, so every
 * screen words failures the same way.
 */
export function errorMessage(err: unknown, t: TFunction): string {
  if (err instanceof ApiError) {
    if (err.isTimeout) return t('common.errors.timeout');
    if (err.isNetworkError || err.status === 0) return t('common.errors.network');
    if (err.status === 401) return t('common.errors.sessionExpired');
    if (err.status === 403) return t('common.errors.forbidden');
    if (err.status === 404) return t('common.errors.notFound');
    if (err.status >= 500) return t('common.errors.server');
    return err.message || t('common.errors.generic');
  }
  return t('common.errors.generic');
}
