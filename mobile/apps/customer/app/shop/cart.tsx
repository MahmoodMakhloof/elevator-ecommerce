/**
 * OWNER: agent "customer-store" — Cart with availability and totals.
 *
 * Works for guests (the cart is on the device). Every time the screen gains
 * focus it re-checks live stock and prices (POST /client/items/availability),
 * so problems surface here — where they can be fixed — not at the last step.
 * A cart holding any unpriced line is sent as a quote request instead of
 * checked out, exactly like the web.
 */

import { useCallback, useMemo } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Button, Card, EmptyState, Input, ListSkeleton, Screen, Text, useI18n, useTheme } from '@montra/core';
import { cartNeedsQuote, cartProSavings, cartProType, cartSubtotal, computeStockIssues, useCart, type CartLine } from '../../src/features/store/cart/cartStore';
import { CartLineRow } from '../../src/features/store/components/CartLineRow';
import { useMoney } from '../../src/features/store/lib/format';
import { useRequireAuth } from '../../src/lib/auth';
import { useStoreAvailability } from '../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../src/features/store/availability/StoreUnavailableBanner';
import { ShareCartButton } from '../../src/features/store/cartShare/ShareCartButton';

export default function ShopCartScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const requireAuth = useRequireAuth();
  const hydrated = useCart((s) => s.hydrated);
  const lines = useCart((s) => s.lines);
  const stock = useCart((s) => s.stock);
  const checking = useCart((s) => s.checking);
  const notes = useCart((s) => s.notes);
  const priceChanges = useCart((s) => s.priceChanges);
  // Store countries only (Egypt today): elsewhere the open market replaces checkout.
  const store = useStoreAvailability();

  useFocusEffect(
    useCallback(() => {
      void useCart
        .getState()
        .hydrate()
        .then(() => useCart.getState().checkAvailability());
    }, []),
  );

  const issues = useMemo(() => computeStockIssues(lines, stock), [lines, stock]);
  const needsQuote = cartNeedsQuote(lines);
  const subtotal = cartSubtotal(lines);
  // Pro savings vs the regular prices (server-checked lines only).
  const proSavings = cartProSavings(lines);
  const proType = cartProType(lines);
  const hasPriceChanges = Object.keys(priceChanges).length > 0;

  const proceed = () => {
    if (!store.available) return;
    if (needsQuote) {
      router.push('/shop/quote');
      return;
    }
    if (!requireAuth('/shop/checkout')) return;
    router.push('/shop/checkout');
  };

  if (!hydrated) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.cart') }} />
        <ListSkeleton />
      </Screen>
    );
  }

  if (lines.length === 0) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.cart') }} />
        <EmptyState
          icon="cart-outline"
          title={t('store.cart.emptyTitle')}
          message={t('store.cart.emptyHint')}
          action={{ label: t('store.cart.browse'), onPress: () => router.push('/shop/search'), icon: 'search' }}
        />
      </Screen>
    );
  }

  const header = (
    <View style={styles.notices}>
      {hasPriceChanges ? (
        <Card style={{ backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warningSoft }}>
          <Text variant="label" tone="warning">
            {t('store.cart.priceChanged')}
          </Text>
          <Button label={t('store.cart.gotIt')} variant="ghost" size="sm" onPress={() => useCart.getState().dismissPriceChanges()} />
        </Card>
      ) : null}
      {issues.length > 0 ? (
        <Card style={{ backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.dangerSoft }}>
          <Text variant="label" tone="danger">
            {t('store.cart.stockIssues', { count: issues.length })}
          </Text>
          <Button label={t('store.cart.fixCart')} variant="outline" size="sm" onPress={() => useCart.getState().resolveStockIssues()} />
        </Card>
      ) : null}
      {needsQuote ? (
        <Card style={{ backgroundColor: theme.colors.accent, borderColor: theme.colors.accent }}>
          <Text variant="label" style={{ color: theme.colors.accentText }}>
            {t('store.cart.quoteNotice')}
          </Text>
        </Card>
      ) : null}
    </View>
  );

  const summary = (
    <View style={styles.summary}>
      <Input
        label={t('store.cart.notes')}
        value={notes}
        onChangeText={(v) => useCart.getState().setNotes(v)}
        placeholder={t('store.cart.notesPlaceholder')}
        multiline
        maxLength={500}
      />
      {!needsQuote ? (
        <Card style={styles.totals}>
          <View style={styles.totalRow}>
            <Text variant="bodyStrong">{t('store.cart.subtotal')}</Text>
            <Text variant="heading">{money(subtotal)}</Text>
          </View>
          {proSavings > 0 ? (
            <View style={styles.totalRow}>
              <Text variant="body" tone="success" style={styles.flex}>
                {t(proType === 'COMPANY' ? 'store.pro.savedCompany' : 'store.pro.savedTechnician', { amount: money(proSavings) })}
              </Text>
            </View>
          ) : null}
          <Text variant="caption">{t('store.cart.shippingNote')}</Text>
        </Card>
      ) : null}
    </View>
  );

  return (
    <Screen
      padded={false}
      footer={
        !store.available ? (
          <StoreUnavailableBanner />
        ) : (
        <Button
          label={needsQuote ? t('store.cart.sendQuote') : t('store.cart.checkout')}
          variant="electric"
          size="lg"
          icon={needsQuote ? 'document-text-outline' : 'lock-closed-outline'}
          disabled={issues.length > 0 || checking}
          loading={checking && lines.length > 0}
          onPress={proceed}
          fullWidth
        />
        )
      }
    >
      <Stack.Screen
        options={{
          title: t('store.cart.titleCount', { count: lines.length }),
          headerRight: () => (needsQuote ? null : <ShareCartButton lines={lines} />),
        }}
      />
      <FlatList
        data={lines}
        keyExtractor={(l: CartLine) => l.itemId}
        renderItem={({ item }: { item: CartLine }) => (
          <CartLineRow line={item} stock={stock[item.itemId]} priceFrom={priceChanges[item.itemId]?.from} />
        )}
        ListHeaderComponent={header}
        ListFooterComponent={summary}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => void useCart.getState().checkAvailability()}
            tintColor={theme.colors.electric}
            colors={[theme.colors.electric]}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  notices: { gap: 8, padding: 12 },
  summary: { padding: 16, gap: 16 },
  totals: { gap: 6 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1 },
});
