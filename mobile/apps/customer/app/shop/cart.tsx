/**
 * OWNER: agent "customer-store" — Cart with availability and totals.
 *
 * Works for guests (the cart is on the device). Every time the screen gains
 * focus it re-checks live stock and prices (POST /client/items/availability),
 * so problems surface here — where they can be fixed — not at the last step.
 *
 * v11 quote cart (owner decisions 2026-12-07): two sections.
 *  - A «اشترِ من مونترا»: priced BUY lines → normal checkout (the only lines it takes).
 *  - B «اطلب عروض أسعار»: quote-only lines and priced lines the customer moved
 *    there → ONE batch quote request (/shop/quote). Each priced line can move
 *    between A and B; quote-only lines stay in B.
 * The footer holds the total and the cart's main action: checkout when A has lines,
 * else the quote request; with both, B carries its own button at the end of its section.
 * The note for the order opens on demand.
 */

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Button, EmptyState, Icon, Input, ListSkeleton, Screen, Text, useI18n, useTheme, type IconName } from '@montra/core';
import { buyLines, cartProSavings, cartProType, cartSubtotal, computeStockIssues, quoteLines, useCart, type CartLine } from '../../src/features/store/cart/cartStore';
import { CartLineRow } from '../../src/features/store/components/CartLineRow';
import { PayBar } from '../../src/features/store/components/PayBar';
import { useMoney } from '../../src/features/store/lib/format';
import { useRequireAuth } from '../../src/lib/auth';
import { useStoreAvailability } from '../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../src/features/store/availability/StoreUnavailableBanner';
import { ShareCartButton } from '../../src/features/store/cartShare/ShareCartButton';

type Row =
  | { type: 'head'; key: string; section: 'buy' | 'quote'; count: number }
  | { type: 'line'; key: string; line: CartLine; first: boolean; last: boolean }
  | { type: 'buyTotals'; key: string }
  | { type: 'quoteAction'; key: string };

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
  const [noteOpen, setNoteOpen] = useState(false);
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

  const buy = useMemo(() => buyLines(lines), [lines]);
  const quote = useMemo(() => quoteLines(lines), [lines]);
  const issues = useMemo(() => computeStockIssues(lines, stock), [lines, stock]);
  const subtotal = cartSubtotal(lines);
  // Pro savings vs the regular prices (server-checked BUY lines only).
  const proSavings = cartProSavings(lines);
  const proType = cartProType(lines);
  const hasPriceChanges = Object.keys(priceChanges).length > 0;

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (buy.length) {
      out.push({ type: 'head', key: 'head-buy', section: 'buy', count: buy.length });
      buy.forEach((l, i) => out.push({ type: 'line', key: `buy-${l.itemId}`, line: l, first: i === 0, last: i === buy.length - 1 }));
      out.push({ type: 'buyTotals', key: 'buy-totals' });
    }
    if (quote.length) {
      out.push({ type: 'head', key: 'head-quote', section: 'quote', count: quote.length });
      quote.forEach((l, i) => out.push({ type: 'line', key: `quote-${l.itemId}`, line: l, first: i === 0, last: i === quote.length - 1 }));
      // With both sections the footer is checkout: B gets its own button.
      if (buy.length) out.push({ type: 'quoteAction', key: 'quote-action' });
    }
    return out;
  }, [buy, quote]);

  const checkout = () => {
    if (!store.available || buy.length === 0) return;
    if (!requireAuth('/shop/checkout')) return;
    router.push('/shop/checkout');
  };
  const askQuotes = () => router.push('/shop/quote');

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

  // ONE notice for what the BUY section has to say (stock › prices),
  // tinted by the most urgent message, the others as divider rows inside it.
  type NoticeRow = { key: string; tone: 'danger' | 'warning'; icon: IconName; text: string; action?: ReactNode };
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
  const noticeBg = { danger: theme.colors.dangerSoft, warning: theme.colors.warningSoft };
  const noticeFg = { danger: theme.colors.danger, warning: theme.colors.warning };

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

  const renderRow = ({ item }: { item: Row }) => {
    switch (item.type) {
      case 'head': {
        const isBuy = item.section === 'buy';
        return (
          <View style={styles.head} accessibilityRole="header">
            <View style={styles.headTitle}>
              <Text variant="subheading" style={styles.flex}>
                {isBuy ? t('store.quoteCart.sectionBuy') : t('store.quoteCart.sectionQuote')}
              </Text>
              <Text variant="small" tone="muted" tabular>
                {t('store.quoteCart.parts', { count: item.count })}
              </Text>
            </View>
            {isBuy ? null : (
              <Text variant="small" tone="muted">
                {t('store.quoteCart.sectionQuoteHint')}
              </Text>
            )}
          </View>
        );
      }
      case 'line':
        return <CartLineRow line={item.line} stock={stock[item.line.itemId]} priceFrom={priceChanges[item.line.itemId]?.from} first={item.first} last={item.last} />;
      case 'buyTotals':
        return (
          <View style={styles.summary}>
            {proSavings > 0 ? (
              <Text variant="label" tone="success">
                {t(proType === 'COMPANY' ? 'store.pro.savedCompany' : 'store.pro.savedTechnician', { amount: money(proSavings) })}
              </Text>
            ) : null}
            <Text variant="small" tone="muted">
              {t('store.cart.shippingNote')}
            </Text>
            {noteOpen || notes ? (
              <Input
                label={t('store.cart.notes')}
                value={notes}
                onChangeText={(v) => useCart.getState().setNotes(v)}
                placeholder={t('store.cart.notesPlaceholder')}
                multiline
                maxLength={500}
                autoFocus={noteOpen && !notes}
              />
            ) : (
              <Pressable onPress={() => setNoteOpen(true)} accessibilityRole="button" style={({ pressed }) => [styles.note, pressed && styles.pressed]}>
                <Icon name="create-outline" size={18} color={theme.colors.actionText} />
                <Text variant="label" tone="link">
                  {t('store.cart.addNote')}
                </Text>
              </Pressable>
            )}
          </View>
        );
      case 'quoteAction':
        return (
          <View style={styles.summary}>
            <Button label={t('store.quoteCart.send')} variant="outline" size="lg" icon="pricetags-outline" onPress={askQuotes} fullWidth />
          </View>
        );
    }
  };

  const footer =
    buy.length > 0 ? (
      !store.available ? (
        <StoreUnavailableBanner />
      ) : (
        <PayBar label={t('store.cart.subtotal')} amount={subtotal} action={t('store.cart.checkout')} disabled={issues.length > 0 || checking} loading={checking} onPress={checkout} />
      )
    ) : (
      // Only quote lines: the open market works in every country.
      <Button label={t('store.quoteCart.send')} variant="electric" size="lg" icon="pricetags-outline" onPress={askQuotes} fullWidth />
    );

  return (
    <Screen padded={false} footer={footer}>
      <Stack.Screen
        options={{
          title: t('store.cart.titleCount', { count: lines.length }),
          headerRight: () => <ShareCartButton lines={lines} />,
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={(r: Row) => r.key}
        renderItem={renderRow}
        ListHeaderComponent={header}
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
  head: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 4 },
  headTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summary: { padding: 16, gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
});
