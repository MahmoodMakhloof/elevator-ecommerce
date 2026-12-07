/**
 * OWNER: agent "customer-store" — Cart with availability and totals.
 *
 * Works for guests (the cart is on the device). Every time the screen gains
 * focus it re-checks live stock and prices (POST /client/items/availability),
 * so problems surface here — where they can be fixed — not at the last step.
 * A cart holding any unpriced line is sent as a quote request instead of
 * checked out, exactly like the web.
 */

import { useCallback, useMemo, type ReactNode } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Button, Card, EmptyState, Icon, Input, ListSkeleton, Price, Screen, storeApi, Text, useI18n, useTheme, type IconName } from '@montra/core';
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

  // ONE notice for everything the cart has to say (stock › prices › unpriced),
  // tinted by the most urgent message, the others as divider rows inside it.
  type NoticeRow = { key: string; tone: 'danger' | 'warning' | 'primary'; icon: IconName; text: string; action?: ReactNode };
  const noticeRows: NoticeRow[] = [];
  if (issues.length > 0) {
    noticeRows.push({
      key: 'stock',
      tone: 'danger',
      icon: 'alert-circle-outline',
      text: t('store.cart.stockIssues', { count: issues.length }),
      action: <Button label={t('store.cart.fixCart')} variant="outline" size="sm" onPress={() => useCart.getState().resolveStockIssues()} />,
    });
  }
  if (hasPriceChanges) {
    noticeRows.push({
      key: 'prices',
      tone: 'warning',
      icon: 'trending-up-outline',
      text: t('store.cart.priceChanged'),
      action: <Button label={t('store.cart.gotIt')} variant="ghost" size="sm" onPress={() => useCart.getState().dismissPriceChanges()} />,
    });
  }
  if (needsQuote) {
    noticeRows.push({ key: 'quote', tone: 'primary', icon: 'document-text-outline', text: t('store.cart.quoteNotice') });
  }
  const noticeBg = { danger: theme.colors.dangerSoft, warning: theme.colors.warningSoft, primary: theme.colors.accent };
  const noticeFg = { danger: theme.colors.danger, warning: theme.colors.warning, primary: theme.colors.accentText };

  const header =
    noticeRows.length > 0 ? (
      <View style={styles.notices}>
        <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: noticeBg[noticeRows[0].tone], borderRadius: theme.radius.lg }]}>
          {noticeRows.map((row, i) => (
            <View
              key={row.key}
              style={[styles.noticeRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderStrong }]}
            >
              <Icon name={row.icon} size={20} color={noticeFg[row.tone]} />
              <View style={styles.noticeBody}>
                <Text variant="caption" style={{ color: theme.colors.text }}>
                  {row.text}
                </Text>
                {row.action ? <View style={styles.noticeAction}>{row.action}</View> : null}
              </View>
            </View>
          ))}
        </View>
      </View>
    ) : null;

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
            <Price amount={subtotal} currency={storeApi.STORE_CURRENCY} variant="heading" currencyStyle={styles.currency} />
          </View>
          {proSavings > 0 ? (
            <View style={styles.totalRow}>
              <Text variant="body" tone="success" style={styles.flex}>
                {t(proType === 'COMPANY' ? 'store.pro.savedCompany' : 'store.pro.savedTechnician', { amount: money(proSavings) })}
              </Text>
            </View>
          ) : null}
          <Text variant="small" tone="muted">
            {t('store.cart.shippingNote')}
          </Text>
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
  notices: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  notice: { paddingHorizontal: 16 },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  noticeBody: { flex: 1, gap: 8 },
  noticeAction: { alignSelf: 'flex-start' },
  currency: { fontSize: 12 },
  summary: { padding: 16, gap: 16 },
  totals: { gap: 8 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1 },
});
