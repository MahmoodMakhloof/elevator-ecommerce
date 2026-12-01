/**
 * OWNER: agent "customer-store" — Unpriced cart items → the open market.
 *
 * The manual quote request (Montra team prices the cart) is retired
 * (backend 410 QUOTE_REQUESTS_RETIRED, docs/STORE.md "Unpriced items"). The
 * cart's UNPRICED lines become one open-market multi-line request
 * (POST /quote-requests/to-market → OpenMarketService.createRequest), traders of
 * the delivery country send offers, and the priced lines stay in the cart for
 * checkout. Sign-in required (the open market needs an account).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { apiErrorMessage, Button, Card, EmptyState, Input, Screen, SectionHeader, storeApi, Text, toast, useI18n, useSession } from '@montra/core';
import { lineNeedsQuote, useCart } from '../../src/features/store/cart/cartStore';
import { productName } from '../../src/features/store/lib/format';
import { useRequireAuth } from '../../src/lib/auth';
import { useStoreAvailability } from '../../src/features/store/availability/useStoreAvailability';

export default function ShopUnpricedToMarketScreen() {
  const { t, locale } = useI18n();
  const requireAuth = useRequireAuth();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const lines = useCart((s) => s.lines);
  const store = useStoreAvailability();
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);

  const unpriced = lines.filter(lineNeedsQuote);
  const pricedLeft = lines.length - unpriced.length;

  if (unpriced.length === 0) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.toMarket.title') }} />
        <EmptyState icon="cart-outline" title={t('store.toMarket.nothing')} action={{ label: t('store.screens.cart'), onPress: () => router.replace('/shop/cart') }} />
      </Screen>
    );
  }

  const send = async () => {
    if (!requireAuth('/shop/quote')) return;
    setSending(true);
    try {
      const res = await storeApi.cartToMarket({
        items: unpriced.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
        countryCode: store.countryCode ?? 'EG',
        notes: notes.trim() || undefined,
        source: 'APP',
      });
      // Only drop lines the server actually posted; skipped ones stay in the cart.
      const skipped = new Set<string>(res?.skippedItemIds ?? []);
      for (const l of unpriced) if (!skipped.has(l.itemId)) useCart.getState().remove(l.itemId);
      toast.success(t('store.toMarket.sent'));
      if (res.requestId) router.replace({ pathname: '/request/[id]', params: { id: res.requestId } });
      else router.replace('/requests');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.toMarket.failed')));
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen
      scroll
      footer={<Button label={t('store.toMarket.send')} variant="electric" size="lg" icon="megaphone-outline" loading={sending} onPress={send} fullWidth />}
    >
      <Stack.Screen options={{ title: t('store.toMarket.title') }} />
      <Text variant="body">{t('store.toMarket.intro')}</Text>
      <SectionHeader title={t('store.toMarket.linesTitle')} />
      <Card style={styles.card}>
        {unpriced.map((l) => (
          <View key={l.itemId} style={styles.row}>
            <Text variant="body" style={styles.flex} numberOfLines={2}>
              {productName(l, locale)}
            </Text>
            <Text variant="label">{`× ${l.quantity}`}</Text>
          </View>
        ))}
      </Card>
      <Input label={t('store.toMarket.notes')} value={notes} onChangeText={setNotes} multiline maxLength={1000} />
      {pricedLeft > 0 ? <Text variant="caption">{t('store.toMarket.pricedStay', { count: pricedLeft })}</Text> : null}
      {!signedIn ? <Text variant="caption">{t('store.toMarket.signIn')}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
