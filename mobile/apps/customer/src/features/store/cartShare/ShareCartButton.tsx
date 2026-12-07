/**
 * «مشاركة السلة»: turns the cart into a 7-day ready-cart link
 * (POST /client/cart-shares) and opens the share sheet — e.g. a technician
 * sends the parts list to the building owner who pays. The link opens the
 * storefront cart page, or this app (/shop/cart-share/<token>) when installed.
 * Prices are never in the link: whoever opens it sees today's prices.
 */

import { useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet } from 'react-native';
import { Icon, storeApi, toast, useI18n, useTheme } from '@montra/core';
import { requireAuth } from '../../../lib/auth';
import { lineMode } from '../cart/cartStore';

export function ShareCartButton({ lines }: { lines: Array<{ itemId: string; quantity: number; price: number; mode?: 'BUY' | 'QUOTE' }> }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (busy || lines.length === 0) return;
    if (!requireAuth('/shop/cart')) return;
    setBusy(true);
    try {
      const res = await storeApi.shareCart(
        lines.slice(0, 20).map((l) => ({
          itemId: l.itemId,
          quantity: Math.min(999, Math.max(1, Math.floor(l.quantity))),
          // v11: the section travels with the link; BUY is the default, so only QUOTE is sent.
          ...(lineMode(l) === 'QUOTE' ? { mode: 'QUOTE' as const } : {}),
        })),
      );
      await Share.share({ message: t('store.cartShare.message', { url: res.url }) });
    } catch {
      toast.error(t('store.cartShare.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      onPress={share}
      accessibilityRole="button"
      accessibilityLabel={t('store.cartShare.action')}
      accessibilityState={{ busy }}
      hitSlop={8}
      style={styles.btn}
    >
      {busy ? <ActivityIndicator color={theme.colors.primary} /> : <Icon name="share-social-outline" size={24} color={theme.colors.primary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({ btn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' } });
