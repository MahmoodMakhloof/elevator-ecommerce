import { useEffect } from 'react';
import { errorMessage, toast, useI18n } from '@montra/core';

/**
 * useApi keeps the old data when a refresh fails. Screens then keep showing
 * the data and only toast the failure instead of swapping to <ErrorState/>.
 */
export function useErrorToast(error: unknown, hasData: boolean): void {
  const { t } = useI18n();
  useEffect(() => {
    if (error && hasData) toast.error(errorMessage(error, t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
}
