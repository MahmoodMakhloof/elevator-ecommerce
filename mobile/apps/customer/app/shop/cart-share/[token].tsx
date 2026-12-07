/**
 * Shared cart (ready cart link): `/cart/share/<token>` on the storefront opens
 * here when the app is installed (+native-intent). Shows the still-purchasable
 * lines at today's prices (GET /client/cart-shares/:token, public) and adds
 * them all to the device cart. Expired links answer 410, unknown ones 404.
 * Params: `token`.
 */

import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Button, Card, EmptyState, ErrorState, Loading, Screen, Text, storeApi, toast, useApi, useI18n, type ApiError } from '@montra/core';
import { normalizeMode, useCart } from '../../../src/features/store/cart/cartStore';
import { ProductImage } from '../../../src/features/store/components/ProductImage';
import { productName, useMoney } from '../../../src/features/store/lib/format';
import { useStoreAvailability } from '../../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../../src/features/store/availability/StoreUnavailableBanner';

export default function SharedCartScreen() {
  const { t, locale } = useI18n();
  const money = useMoney();
  const store = useStoreAvailability();
  const { token } = useLocalSearchParams<{ token: string }>();
  const { data, error, loading, reload } = useApi((signal) => storeApi.getSharedCart(String(token), signal), [token], { enabled: !!token });
  const [adding, setAdding] = useState(false);

  const header = <Stack.Screen options={{ title: t('store.cartShare.title') }} />;
  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <Loading />
      </Screen>
    );
  }
  const status = (error as ApiError | null)?.status;
  if (error && (status === 404 || status === 410)) {
    return (
      <Screen padded={false}>
        {header}
        <EmptyState
          icon="link-outline"
          title={t(status === 410 ? 'store.cartShare.expired' : 'store.cartShare.notFound')}
          action={{ label: t('store.cart.browse'), onPress: () => router.replace('/shop/search'), icon: 'search' }}
        />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const addAll = () => {
    setAdding(true);
    let added = 0;
    for (const line of data.items) {
      const item: storeApi.StoreItem = {
        id: line.itemId,
        slug: line.slug,
        name: line.name,
        nameAr: line.nameAr,
        images: line.image ? [line.image] : [],
        category: { id: '', name: '' },
        finalPrice: line.price,
        stockAvailability: { totalStock: line.inStock ? line.quantity : 0, lowestLeadTime: 0, isAvailable: line.inStock },
      };
      // v11: keep the sender's section (no mode = BUY; an unpriced line is always QUOTE).
      if (useCart.getState().add(item, line.quantity, normalizeMode(line.mode)) === 'added') added += 1;
    }
    setAdding(false);
    if (added < data.items.length) toast.error(t('store.cartShare.cartFull'));
    else toast.success(t('store.cartShare.added', { count: added }));
    router.replace('/shop/cart');
  };

  // Quote lines («اطلب عروض أسعار») have no price to pay.
  const total = data.items.filter((l) => l.price > 0 && normalizeMode(l.mode) === 'BUY').reduce((s, l) => s + l.price * l.quantity, 0);

  return (
    <Screen
      padded={false}
      footer={
        !store.available ? (
          <StoreUnavailableBanner />
        ) : data.items.length > 0 ? (
          <Button label={t('store.cartShare.addAll')} variant="electric" size="lg" icon="cart-outline" loading={adding} onPress={addAll} fullWidth />
        ) : null
      }
    >
      {header}
      <FlatList
        data={data.items}
        keyExtractor={(l: storeApi.SharedCartItem) => l.itemId}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.head}>
            <Text variant="caption">{t('store.cartShare.intro')}</Text>
            {data.droppedCount > 0 ? (
              <Text variant="caption" tone="warning">
                {t('store.cartShare.dropped', { count: data.droppedCount })}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={<EmptyState icon="cart-outline" title={t('store.cartShare.empty')} />}
        renderItem={({ item }: { item: storeApi.SharedCartItem }) => (
          <Card style={styles.row}>
            <ProductImage uri={item.image} size={56} />
            <View style={styles.flex}>
              <Text variant="label" numberOfLines={2}>
                {productName(item, locale)}
              </Text>
              <Text variant="caption">
                {t('store.cartShare.lineQty', { count: item.quantity })} · {money(item.price)}
              </Text>
              {!item.inStock ? (
                <Text variant="caption" tone="danger">
                  {t('store.cartShare.outOfStock')}
                </Text>
              ) : null}
            </View>
          </Card>
        )}
        ListFooterComponent={
          data.items.length > 0 ? (
            <Card style={styles.total}>
              <Text variant="bodyStrong">{t('store.cart.subtotal')}</Text>
              <Text variant="heading">{money(total)}</Text>
            </Card>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 8 },
  head: { gap: 4, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
});
