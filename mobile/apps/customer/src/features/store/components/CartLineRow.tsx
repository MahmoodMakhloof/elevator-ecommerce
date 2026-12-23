/**
 * OWNER: agent "customer-store".
 * One cart line: photo, name, unit price, stepper, remove, line total and
 * the live stock verdict from the last availability check.
 * v11: a priced line can move between «اشترِ من مونترا» (BUY) and «اطلب عروض
 * أسعار» (QUOTE); a quote-only line has no price and cannot move to BUY.
 * Quote lines show no price or total and no stock verdict (traders answer them).
 * Rows of one section share a white card: `first` / `last` round its corners.
 */

import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { assetUrl, Icon, MAX_BATCH_QUANTITY, Price, storeApi, Text, toast, useI18n, useTheme } from '@montra/core';
import { isQuoteLine, lineNeedsQuote, linePro, MAX_LINE_QUANTITY, useCart, type CartLine, type LineStock } from '../cart/cartStore';
import { productName, useMoney } from '../lib/format';
import { ProductImage } from './ProductImage';
import { QuantityStepper } from './QuantityStepper';
import { ProDiscountBadge } from './ProDiscountBadge';

function CartLineRowBase({ line, stock, priceFrom, first, last }: { line: CartLine; stock?: LineStock; priceFrom?: number; first: boolean; last: boolean }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const name = productName(line, locale);
  const quote = isQuoteLine(line);
  const quoteOnly = lineNeedsQuote(line);
  const move = () => {
    useCart.getState().setMode(line.itemId, quote ? 'BUY' : 'QUOTE');
    toast.success(quote ? t('store.quoteCart.movedToBuy') : t('store.quoteCart.movedToQuote'));
  };
  // Pro price from the last server check (what checkout will charge).
  const pro = quote ? null : linePro(line);

  let warning: string | null = null;
  if (stock && !stock.exists && !quote) warning = t('store.cart.gone');
  else if (stock && !quote && stock.available <= 0) warning = t('store.cart.soldOut');
  else if (stock && !quote && stock.available < line.quantity) warning = t('store.cart.onlyLeft', { count: stock.available });

  const max = quote ? MAX_BATCH_QUANTITY : stock && !quote && stock.exists && stock.available > 0 ? Math.max(line.quantity, stock.available) : MAX_LINE_QUANTITY;

  const radius = theme.radius.lg;
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: theme.colors.card },
        first ? { borderTopStartRadius: radius, borderTopEndRadius: radius } : { borderTopWidth: 1, borderTopColor: theme.colors.divider },
        last && { borderBottomStartRadius: radius, borderBottomEndRadius: radius },
      ]}
    >
      <Pressable
        onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: line.itemId } })}
        accessibilityRole="button"
        accessibilityLabel={name}
      >
        <ProductImage uri={assetUrl(line.image)} size={72} />
      </Pressable>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text variant="label" numberOfLines={2} style={styles.name}>
            {name}
          </Text>
          <Pressable
            onPress={() => useCart.getState().remove(line.itemId)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('store.cart.remove', { name })}
            style={styles.remove}
          >
            <Icon name="trash-outline" size={20} color={theme.colors.textMuted} />
          </Pressable>
        </View>
        {quoteOnly ? (
          <Text variant="small" tone="muted" style={styles.detail}>
            {t('store.quoteCart.quoteOnly')}
          </Text>
        ) : null}
        {pro ? <ProDiscountBadge regularPrice={pro.regularPrice} type={pro.type} /> : null}
        <View style={styles.bottom}>
          <QuantityStepper value={line.quantity} onChange={(q) => useCart.getState().setQuantity(line.itemId, q)} max={max} compact />
          {!quote ? (
            <View style={styles.amounts}>
              <Price amount={line.price * line.quantity} currency={storeApi.STORE_CURRENCY} variant="bodyStrong" style={styles.total} currencyStyle={styles.currency} />
              {/* One piece costs what the line costs: the unit price shows from two up. */}
              {priceFrom !== undefined ? (
                <Text variant="small" tone="warning">
                  {t('store.cart.wasPrice', { price: money(priceFrom) })}
                </Text>
              ) : line.quantity > 1 ? (
                <Text variant="small" tone="muted">
                  {t('store.cart.unitPrice', { price: money(line.price) })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
        {!quoteOnly ? (
          <Pressable onPress={move} accessibilityRole="button" hitSlop={{ top: 6, bottom: 8, left: 8, right: 8 }} style={({ pressed }) => [styles.move, pressed && styles.pressed]}>
            <Text variant="label" tone="link" style={styles.detail}>
              {quote ? t('store.quoteCart.moveToBuy') : t('store.quoteCart.moveToQuote')}
            </Text>
          </Pressable>
        ) : null}
        {warning ? (
          <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {warning}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export const CartLineRow = memo(CartLineRowBase);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, padding: 12, marginHorizontal: 16 },
  body: { flex: 1, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  name: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '500' },
  detail: { fontSize: 13 },
  remove: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginTop: -8, marginEnd: -8 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  amounts: { alignItems: 'flex-end' },
  total: { fontSize: 16, fontWeight: '700' },
  currency: { fontSize: 12 },
  move: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
