/**
 * «اطلب عروض أسعار من تجار تانيين» on a store item (COMPLETE-MARKET store link):
 * opens the request form prefilled with the item name (and brand), so the
 * customer can compare traders' prices in the open market.
 */
import { router } from 'expo-router';
import { Button, useI18n } from '@montra/core';

export function QuoteFromTradersButton({ name, brand }: { name: string; brand?: string | null }) {
  const { t } = useI18n();
  return (
    <Button
      label={t('market.storeLink.askTraders')}
      variant="outline"
      icon="pricetags-outline"
      fullWidth
      onPress={() => router.push({ pathname: '/request/new', params: { title: name.slice(0, 200), ...(brand ? { brand } : {}) } })}
    />
  );
}
