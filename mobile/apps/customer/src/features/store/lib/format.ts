/**
 * OWNER: agent "customer-store".
 * Display helpers shared by store screens. Money always goes through core
 * formatMoney with the currency the payload carries (EGP today; the backend
 * has no multi-currency store, so nothing here converts).
 */

import { useCallback } from 'react';
import { assetUrl, formatMoney, storeApi, useI18n, type Locale, type Money } from '@montra/core';

export interface NamedProduct {
  name: string;
  nameAr?: string | null;
}

/** Arabic name when the UI is Arabic and one exists, else the catalogue name. */
export function productName(p: NamedProduct | null | undefined, locale: Locale): string {
  if (!p) return '';
  return locale === 'ar' ? p.nameAr || p.name : p.name || p.nameAr || '';
}

export function productDescription(
  p: { description?: string | null; descriptionAr?: string | null },
  locale: Locale,
): string {
  return (locale === 'ar' ? p.descriptionAr || p.description : p.description || p.descriptionAr) || '';
}

/** First image as an absolute URL (uploads arrive as "/uploads/x.webp"). */
export function productImage(images: string[] | null | undefined): string | null {
  return assetUrl(images?.[0] ?? null);
}

export function toNumber(v: Money | null | undefined): number {
  const n = typeof v === 'string' ? Number(v) : v ?? 0;
  return Number.isFinite(n) ? n : 0;
}

/** `money(250)` → "250 ج.م"; pass the order/wallet currency when known. */
export function useMoney(): (amount: Money | null | undefined, currency?: string | null) => string {
  const { locale } = useI18n();
  return useCallback(
    (amount, currency) => formatMoney(toNumber(amount), currency || storeApi.STORE_CURRENCY, undefined, locale),
    [locale],
  );
}

/** Short order reference for headers when orderNumber is missing. */
export function orderRef(order: { id: string; orderNumber?: string | null }): string {
  return order.orderNumber || order.id.slice(-6).toUpperCase();
}
