/**
 * «قارن بأسعار تجار آخرين» under a PRICED store item (COMPLETE-MARKET store
 * link): opens the request form prefilled with the item (name, linked brand,
 * category, main photo) so the customer can compare traders' prices in the
 * open market. Quote-only items do not show it: their primary action is
 * already «اطلب عروض أسعار لهذه القطعة» (owner decision 2026-12-07).
 */
import { router } from 'expo-router';
import { Button, useI18n } from '@montra/core';
import { itemRequestParams } from './itemRequest';

export function QuoteFromTradersButton({ item }: { item: Parameters<typeof itemRequestParams>[0] }) {
  const { t } = useI18n();
  return (
    <Button
      label={t('market.storeLink.askTraders')}
      variant="outline"
      icon="pricetags-outline"
      fullWidth
      onPress={() => router.push({ pathname: '/request/new', params: itemRequestParams(item) })}
    />
  );
}
