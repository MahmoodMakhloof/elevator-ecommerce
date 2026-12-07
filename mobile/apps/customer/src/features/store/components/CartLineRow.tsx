/**
 * OWNER: agent "customer-store".
 * One cart line: photo, name, unit price, stepper, remove, line total and
 * the live stock verdict from the last availability check.
 * v11: a priced line can move between «اشترِ من مونترا» (BUY) and «اطلب عروض
 * أسعار» (QUOTE); a quote-only line has no price and cannot move to BUY.
 * Quote lines show no price or total and no stock verdict (traders answer them).
 */

import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { assetUrl, Button, Icon, MAX_BATCH_QUANTITY, Text, toast, useI18n, useTheme } from '@montra/core';
import { isQuoteLine, lineNeedsQuote, linePro, MAX_LINE_QUANTITY, useCart, type CartLine, type LineStock } from '../cart/cartStore';
import { productName, useMoney } from '../lib/format';
import { ProductImage } from './ProductImage';
import { QuantityStepper } from './QuantityStepper';
import { ProDiscountBadge } from './ProDiscountBadge';

function CartLineRowBase({ line, stock, priceFrom }: { line: CartLine; stock?: LineStock; priceFrom?: number }) {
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

  return (
    <View style={[styles.row, { borderBottomColor: theme.colors.border }]}>
      <Pressable
        onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: line.itemId } })}
        accessibilityRole="button"
        accessibilityLabel={name}
      >
        <ProductImage uri={assetUrl(line.image)} size={72} />
      </Pressable>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text variant="label" numberOfLines={2} style={styles.flex}>
            {name}
          </Text>
          <Pressable
            onPress={() => useCart.getState().remove(line.itemId)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('store.cart.remove', { name })}
            style={styles.remove}
          >
            <Icon name="trash-outline" size={20} color={theme.colors.danger} />
          </Pressable>
        </View>
        {quoteOnly ? (
          <Text variant="caption" tone="primary">
            {t('store.quoteCart.quoteOnly')}
          </Text>
        ) : quote ? null : (
          <View style={styles.priceRow}>
            <Text variant="caption">{t('store.cart.unitPrice', { price: money(line.price) })}</Text>
            {priceFrom !== undefined ? (
              <Text variant="small" tone="warning">
                {t('store.cart.wasPrice', { price: money(priceFrom) })}
              </Text>
            ) : null}
          </View>
        )}
        {pro ? <ProDiscountBadge regularPrice={pro.regularPrice} type={pro.type} /> : null}
        <View style={styles.bottom}>
          <QuantityStepper value={line.quantity} onChange={(q) => useCart.getState().setQuantity(line.itemId, q)} max={max} compact />
          {!quote ? <Text variant="bodyStrong">{money(line.price * line.quantity)}</Text> : null}
        </View>
        {!quoteOnly ? (
          <View style={styles.moveRow}>
            <Button
              label={quote ? t('store.quoteCart.moveToBuy') : t('store.quoteCart.moveToQuote')}
              variant="ghost"
              size="sm"
              icon={quote ? 'cart-outline' : 'pricetags-outline'}
              onPress={move}
            />
          </View>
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
  row: { flexDirection: 'row', gap: 12, padding: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1 },
  remove: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginTop: -8, marginEnd: -8 },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  moveRow: { alignItems: 'flex-start', marginStart: -12 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
