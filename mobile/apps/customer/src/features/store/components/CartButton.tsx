/**
 * OWNER: agent "customer-store".
 * Header cart icon with a count badge. Mounting it also hydrates the device
 * cart, so the count is right as soon as the Store tab opens.
 */

import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useI18n, useTheme } from '@montra/core';
import { cartCount, useCart } from '../cart/cartStore';

export function CartButton() {
  const { t } = useI18n();
  const theme = useTheme();
  const count = useCart((s) => cartCount(s.lines));
  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);
  return (
    <Pressable
      onPress={() => router.push('/shop/cart')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('store.cart.a11yOpen', { count })}
      style={styles.btn}
    >
      <Icon name="cart-outline" size={26} color={theme.colors.text} />
      {count > 0 ? (
        <View style={[styles.badge, { backgroundColor: theme.colors.electric }]}>
          <Text variant="small" style={{ color: theme.colors.onElectric, fontWeight: '700' }}>
            {count > 99 ? '99+' : count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, end: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
