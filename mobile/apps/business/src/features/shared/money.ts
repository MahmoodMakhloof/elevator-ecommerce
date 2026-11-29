/**
 * OWNER: agent "business-factory-shared".
 * The platform ledger (position, statement, dues invoices) carries no currency
 * field: it is kept in the platform currency. One hook so every finance screen
 * formats it the same way and a future per-country ledger changes one place.
 */

import { useCallback } from 'react';
import { cabinApi, formatMoney, useI18n } from '@montra/core';

export function usePlatformMoney(): (amount: number | string | null | undefined) => string {
  const { locale } = useI18n();
  return useCallback((amount) => formatMoney(amount, cabinApi.PLATFORM_CURRENCY, null, locale), [locale]);
}
