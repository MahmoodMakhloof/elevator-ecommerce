/**
 * OWNER: agent "customer-store".
 * Product tile for the two-column grids and the rails (the site's ProductCard): the photo on
 * the card's own white, a heart, the brand, a two-line name, then one row: the price with a
 * soft «+» that adds one to the cart, or «اطلب عرض سعر» for a product without a price. In
 * stock is the normal case and says nothing; only «غير متوفر حاليًا» takes a line (and the «+»
 * with it). Fixed height so rows line up and FlatList can recycle cells cheaply.
 */

import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, Price, storeApi, Text, toast, useI18n, listSeparator, useTheme } from '@montra/core';
import { itemRequestParams } from '../../market/itemRequest';
import { useStoreAvailability } from '../availability/useStoreAvailability';
import { useCart } from '../cart/cartStore';
import { FavoriteButton } from '../favorites/FavoriteButton';
import { productImage, productName, useMoney } from '../lib/format';
import { ProductImage } from './ProductImage';
import { ProBadge, proOf, StruckRegularPrice } from './ProDiscountBadge';

/** 130 photo · 18 brand · 44 name · 6 · 44 price row · 12. */
export const ITEM_CARD_HEIGHT = 254;

function ItemCardBase({ item, onFavorite }: { item: storeApi.StoreItem; /** After the heart changed (the favourites list drops the card). */ onFavorite?: (saved: boolean) => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const store = useStoreAvailability();
  const name = productName(item, locale);
  const brand = item.brandRef ? productName(item.brandRef, locale) : null;
  const priced = item.finalPrice > 0;
  const inStock = !!item.stockAvailability?.isAvailable;
  const priceLabel = priced ? money(item.finalPrice) : t('store.item.priceOnRequest');
  // Verified pro price (signed-in technician/company): badge over the photo,
  // regular price struck under theirs, so the fixed card height holds.
  const pro = priced ? proOf(item) : null;
  const a11y = [
    name,
    brand,
    priceLabel,
    pro ? t(pro.type === 'COMPANY' ? 'store.pro.companyBadge' : 'store.pro.badge') : null,
    pro ? t('store.pro.regular', { price: money(pro.regularPrice) }) : null,
    priced && !inStock ? t('store.item.outOfStock') : null,
  ]
    .filter(Boolean)
    .join(listSeparator());

  const add = () => {
    const cart = useCart.getState();
    const inCart = cart.lines.find((l) => l.itemId === item.id)?.quantity ?? 0;
    if ((item.stockAvailability?.totalStock ?? 0) - inCart < 1) {
      toast.error(t('store.item.outOfStock'));
      return;
    }
    if (cart.add(item, 1) === 'full') toast.error(t('store.cart.full'));
    else toast.success(t('store.item.added'));
  };

  // What the tile says is spoken by the link under it, so the texts themselves are skipped.
  const silent = { pointerEvents: 'none', importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const;

  return (
    <Card padded={false} style={styles.card}>
      {/* The whole tile opens the product; the heart and the «+» sit above it as buttons of their own. */}
      <Pressable
        onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: item.id } })}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: theme.colors.background }]}
      />
      <View style={styles.imageWrap} {...silent}>
        <ProductImage uri={productImage(item.images)} />
        {pro ? <ProBadge type={pro.type} style={styles.proBadge} /> : null}
      </View>
      <View style={styles.text} {...silent}>
        {/* The line is kept without a brand (its category), so names and prices of a row stay level. */}
        <Text variant="small" tone="muted" numberOfLines={1} style={styles.brand}>
          {brand ?? productName(item.category, locale)}
        </Text>
        <Text variant="label" numberOfLines={2} style={styles.name}>
          {name}
        </Text>
      </View>
      {priced ? (
        <View style={styles.foot} pointerEvents="box-none">
          <View style={styles.price} {...silent}>
            <Price amount={item.finalPrice} currency={storeApi.STORE_CURRENCY} variant="bodyStrong" numberOfLines={1} style={styles.amount} currencyStyle={styles.currency} />
            {!inStock ? (
              <Text variant="small" tone="muted" numberOfLines={1} style={styles.note}>
                {t('store.item.outOfStock')}
              </Text>
            ) : pro ? (
              <StruckRegularPrice regularPrice={pro.regularPrice} />
            ) : null}
          </View>
          {inStock && store.available ? (
            <Pressable
              onPress={add}
              accessibilityRole="button"
              accessibilityLabel={`${t('store.item.addToCart')}: ${name}`}
              hitSlop={4}
              style={({ pressed }) => [styles.add, { backgroundColor: pressed ? theme.colors.action : theme.colors.actionSoft, borderRadius: theme.radius.md }]}
            >
              {({ pressed }) => <Icon name="add" size={22} color={pressed ? theme.colors.onAction : theme.colors.actionText} />}
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.foot} pointerEvents="box-none">
          <Button
            label={t('store.quoteCart.askPrimary')}
            accessibilityLabel={`${t('store.quoteCart.askPrimary')}: ${name}`}
            variant="actionOutline"
            size="sm"
            onPress={() => router.push({ pathname: '/request/new', params: itemRequestParams(item, 1) })}
            style={styles.quote}
          />
        </View>
      )}
      <View style={styles.heart}>
        <FavoriteButton itemId={item.id} returnTo={`/shop/item/${item.slug || item.id}`} onPhoto onChange={onFavorite} />
      </View>
    </Card>
  );
}

export const ItemCard = memo(ItemCardBase);

const styles = StyleSheet.create({
  card: { flex: 1, height: ITEM_CARD_HEIGHT },
  imageWrap: { height: 130, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 6 },
  heart: { position: 'absolute', top: 0, end: 0 },
  proBadge: { position: 'absolute', top: 10, start: 10 },
  text: { paddingHorizontal: 12 },
  brand: { fontSize: 12, lineHeight: 18 },
  name: { height: 44, fontSize: 15, lineHeight: 22, fontWeight: '500' },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, height: 44, marginTop: 6, marginHorizontal: 12, marginBottom: 12 },
  price: { flex: 1, minWidth: 0 },
  amount: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  currency: { fontSize: 12 },
  note: { fontSize: 12, lineHeight: 16 },
  add: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  quote: { flex: 1, minHeight: 44, borderRadius: 12, paddingHorizontal: 8 },
});
