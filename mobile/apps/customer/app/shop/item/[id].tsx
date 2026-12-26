/**
 * OWNER: agent "customer-store" — Item detail: images, price, stock, specs,
 * description, quantity, add to cart, WhatsApp share.
 * Params: `id` item id or slug (share links use the slug).
 *
 * Customers never see supplier listings (the API hides them): one Montra
 * price and the aggregated stock, as on the web. Rules mirrored from the web
 * product page:
 *  - priced + in stock → add to cart (quantity capped at the stock);
 *  - priced + out of stock → button disabled, "request it" offered instead;
 *  - unpriced (finalPrice 0) → v11 (owner 2026-12-07): primary «اطلب عرض سعر» opens
 *    the request linked to this catalog item (locked catalog card, quantity carried);
 *    secondary «أضف للسلة» adds it to the cart's «اطلب عروض أسعار» section, so one
 *    request can cover several products. Short labels: nothing truncates at 360 dp
 *    (stepper + «أضف للسلة» on one row, the primary full width under it).
 *  - priced → one path, buy from Montra (the «قارن بأسعار تجار آخرين» link is removed).
 *  - lead time 999 is the backend's "no listing" sentinel, never shown.
 *  - outside store countries (useStoreAvailability) the purchase footer is
 *    replaced by the open-market banner; browsing stays open.
 *  - verified technicians/companies may get Montra's pro discount:
 *    `proDiscountType` → «سعر الفنيين»/«سعر الشركات» badge with the regular
 *    price struck through.
 *  - the lesson of the part it is («دليل الصيانة»), when a guide teaches it.
 *  - «تقييم عملاء مونترا» line under the name; at the end the faults it repairs, «منتجات مشابهة» (its near sizes and
 *    makers) and «تصفح أيضًا» (its shelf narrowed to its size, origin or maker), as on the web.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, DetailSkeleton, ErrorState, Icon, PartGuideCard, Price, Screen, SectionHeader, storeApi, Text, toast, useApi, useI18n, useTheme } from '@montra/core';
import { MAX_LINE_QUANTITY, useCart } from '../../../src/features/store/cart/cartStore';
import { CartButton } from '../../../src/features/store/components/CartButton';
import { ImageGallery } from '../../../src/features/store/components/ImageGallery';
import { QuantityStepper } from '../../../src/features/store/components/QuantityStepper';
import { RequestPartCta } from '../../../src/features/store/components/RequestPartCta';
import { SpecsTable } from '../../../src/features/store/components/SpecsTable';
import { productDescription, productName, useMoney } from '../../../src/features/store/lib/format';
import { itemWebUrl, shareViaWhatsApp } from '../../../src/features/store/lib/share';
import { specRows } from '../../../src/features/store/lib/specs';
import { useStoreAvailability } from '../../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../../src/features/store/availability/StoreUnavailableBanner';
import { FavoriteButton } from '../../../src/features/store/favorites/FavoriteButton';
import { ProDiscountBadge } from '../../../src/features/store/components/ProDiscountBadge';
import { usePriceScope } from '../../../src/features/store/hooks/usePriceScope';
import { UsedAlternatives } from '../../../src/features/used/StoreLink';
import { MontraRatingLine } from '../../../src/features/store/components/MontraRatingLine';
import { ItemChoices } from '../../../src/features/store/components/ItemChoices';
import { NeededFor } from '../../../src/features/store/components/NeededFor';
import { RelatedItems } from '../../../src/features/store/components/RelatedItems';
import { itemRequestParams } from '../../../src/features/market/itemRequest';
import { WhatsAppAsk } from '../../../src/features/market/WhatsAppAsk';

export default function ShopItemIdScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = String(id ?? '');
  // Price scope in the deps: signing in as a verified pro reloads the pro price.
  const priceScope = usePriceScope();
  const { data: item, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.getItem(key, signal), [key, priceScope], {
    enabled: !!key,
  });
  const [qty, setQty] = useState(1);
  const inCart = useCart((s) => (item ? s.lines.find((l) => l.itemId === item.id)?.quantity ?? 0 : 0));
  const store = useStoreAvailability();

  if (loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.item') }} />
        <DetailSkeleton />
      </Screen>
    );
  }
  if (error || !item) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.item') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const name = productName(item, locale);
  const description = productDescription(item, locale);
  const priced = item.finalPrice > 0;
  const stock = item.stockAvailability ?? { totalStock: 0, lowestLeadTime: 999, isAvailable: false };
  const inStock = stock.isAvailable && stock.totalStock > 0;
  const leadTime = stock.lowestLeadTime;
  const hasLeadTime = priced && leadTime > 0 && leadTime < 999;
  // Room left for this item given what is already in the cart.
  const maxQty = priced ? Math.max(1, Math.min(MAX_LINE_QUANTITY, stock.totalStock - inCart)) : MAX_LINE_QUANTITY;
  const canAdd = !priced || (inStock && stock.totalStock - inCart > 0);
  const rows = specRows(item.specifications ?? null, item, t);
  const brandName = item.brandRef ? productName(item.brandRef, locale) : null;

  const add = () => {
    // Quote-only items join the cart's «اطلب عروض أسعار» section (always QUOTE).
    const result = useCart.getState().add(item, Math.min(qty, maxQty), priced ? undefined : 'QUOTE');
    if (result === 'full') {
      toast.error(t('store.cart.full'));
      return;
    }
    toast.success(priced ? t('store.item.added') : t('store.quoteCart.itemAdded'));
    setQty(1);
  };

  const share = () => {
    const priceText = priced ? money(item.finalPrice) : t('store.item.priceOnRequest');
    void shareViaWhatsApp(t('store.item.shareText', { name, price: priceText, url: itemWebUrl(item) }));
  };

  // Quote-only: the catalog-linked open-market request for this item (traders answer; free).
  const askTraders = () => router.push({ pathname: '/request/new', params: itemRequestParams(item, qty) });

  const footer = !priced ? (
    <View style={styles.footerStack}>
      <View style={styles.footer}>
        <QuantityStepper value={qty} onChange={setQty} max={MAX_LINE_QUANTITY} />
        <View style={styles.flex}>
          <Button label={t('store.quoteCart.addSecondary')} variant="outline" size="lg" icon="cart-outline" onPress={add} fullWidth />
        </View>
      </View>
      <View style={styles.footer}>
        <View style={styles.flex}>
          <Button label={t('store.quoteCart.askPrimary')} variant="electric" size="lg" icon="pricetags-outline" onPress={askTraders} fullWidth />
        </View>
        <WhatsAppAsk square parts={[{ name, quantity: qty, itemId: item.id }]} />
      </View>
    </View>
  ) : !store.available ? (
    <StoreUnavailableBanner />
  ) : (
    <View style={styles.footer}>
      <QuantityStepper value={Math.min(qty, maxQty)} onChange={setQty} max={maxQty} />
      <View style={styles.flex}>
        <Button
          label={canAdd ? t('store.item.addToCart') : t('store.item.outOfStock')}
          variant="electric"
          size="lg"
          icon="cart-outline"
          disabled={!canAdd}
          onPress={add}
          fullWidth
        />
      </View>
    </View>
  );

  return (
    <Screen scroll padded={false} refreshing={refreshing} onRefresh={refresh} footer={footer}>
      <Stack.Screen
        options={{
          title: t('store.screens.item'),
          headerRight: () => (
            <View style={styles.headerActions}>
              <FavoriteButton itemId={item.id} returnTo={`/shop/item/${item.slug || item.id}`} />
              <CartButton />
            </View>
          ),
        }}
      />
      <ImageGallery images={item.images ?? []} name={name} />

      <View style={styles.body}>
        <View style={styles.titleBlock}>
          {/* Brand · category: 13 muted links, 44 tall (no uppercase, no chips) */}
          <View style={styles.eyebrow}>
            {brandName && item.brandRef ? (
              <>
                <Pressable
                  onPress={() => router.push({ pathname: '/shop/brand/[id]', params: { id: item.brandRef?.slug ?? '' } })}
                  accessibilityRole="link"
                  style={styles.eyebrowLink}
                >
                  <Text variant="small" style={{ color: theme.colors.actionText }}>
                    {brandName}
                  </Text>
                </Pressable>
                <Text variant="small" tone="muted" importantForAccessibility="no">
                  ·
                </Text>
              </>
            ) : null}
            {item.category?.id ? (
              <Pressable
                onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: item.category.id } })}
                accessibilityRole="link"
                style={styles.eyebrowLink}
              >
                <Text variant="small" tone="muted">
                  {productName(item.category, locale)}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          <MontraRatingLine />
        </View>

        {/* The hero (ق١): the price, by size alone — radius 20, padding 20, shadow-1 */}
        <Card style={[styles.priceCard, { borderRadius: theme.radius.xl, padding: theme.spacing.lg + 4 }]}>
          {priced ? (
            <>
              {item.proDiscountType && item.regularPrice && item.regularPrice > item.finalPrice ? (
                <ProDiscountBadge regularPrice={item.regularPrice} type={item.proDiscountType} />
              ) : null}
              <Price
                amount={item.finalPrice}
                currency={storeApi.STORE_CURRENCY}
                variant="display"
                style={styles.heroPrice}
                currencyStyle={styles.heroCurrency}
              />
              <View style={styles.stockRow}>
                <View style={[styles.dot, { backgroundColor: inStock ? theme.colors.success : theme.colors.danger }]} />
                <Text variant="small" tone={inStock ? 'success' : 'danger'} tabular>
                  {inStock ? t('store.item.inStockCount', { count: stock.totalStock }) : t('store.item.outOfStock')}
                </Text>
                {hasLeadTime ? (
                  <Text variant="small" tone="muted" tabular>
                    · {t('store.item.shipsIn', { count: leadTime })}
                  </Text>
                ) : null}
              </View>
              {inCart > 0 ? <Text variant="small" tone="muted">{t('store.item.inCart', { count: inCart })}</Text> : null}
            </>
          ) : (
            <>
              <Badge label={t('store.item.quoteBadge')} tone="primary" icon="document-text-outline" />
              <Text variant="caption">{t('store.item.quoteHint')}</Text>
              {inCart > 0 ? <Text variant="small" tone="muted">{t('store.item.inCart', { count: inCart })}</Text> : null}
            </>
          )}
        </Card>

        <Button label={t('store.item.shareWhatsapp')} variant="outline" icon="logo-whatsapp" onPress={share} fullWidth />

        {priced && !inStock ? <RequestPartCta compact /> : null}
        {/* Store <-> used link: «بدائل مستعملة» while the product is unavailable. */}
        <UsedAlternatives itemId={item.id} unavailable={!inStock} />
        <PartGuideCard name={item.nameAr || item.name} shelf={item.category?.slug} onOpen={(slug) => router.push({ pathname: '/guides/[slug]', params: { slug } })} />

        {rows.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title={t('store.item.specs')} />
            <SpecsTable rows={rows} />
          </View>
        ) : null}

        {description ? (
          <View style={styles.section}>
            <SectionHeader title={t('store.item.description')} />
            <Text variant="body" selectable>
              {description}
            </Text>
          </View>
        ) : null}

        <NeededFor name={item.nameAr || item.name} shelf={item.category?.slug} />

        <Card style={styles.guarantee}>
          <Icon name="shield-checkmark-outline" size={20} color={theme.colors.action} />
          <Text variant="caption" tone="muted" style={styles.flex}>
            {t('store.item.guarantee')}
          </Text>
        </Card>
      </View>
      <RelatedItems itemId={item.id} />
      <ItemChoices itemId={item.id} shelfSlug={item.category?.slug} />
      <View style={styles.bottomSpace} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 16 },
  bottomSpace: { height: 16 },
  titleBlock: { gap: 8 },
  eyebrow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: -8 },
  eyebrowLink: { minHeight: 44, justifyContent: 'center' },
  priceCard: { gap: 8 },
  heroPrice: { fontSize: 32, lineHeight: 42 },
  heroCurrency: { fontSize: 12 },
  stockRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  section: { gap: 12 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footerStack: { gap: 12 },
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  guarantee: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
