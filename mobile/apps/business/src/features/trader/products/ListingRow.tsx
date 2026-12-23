import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Badge,
  Button,
  Icon,
  Input,
  Price,
  Text,
  assetUrl,
  currencyLabel,
  toast,
  traderApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { radii } from '../../business/dense/tokens';
import { StatusBadge } from '../shared/StatusBadge';
import { actionErrorMessage } from '../shared/errors';
import { firstImage, itemName, parseDecimal, parseWhole, sanitizeDecimalInput, sanitizeWholeInput, toAmount } from '../shared/format';
import { LOW_STOCK, priceGuardToast } from './listingLogic';

export interface ListingRowProps {
  listing: traderApi.Listing;
  expanded: boolean;
  onToggleExpand: (id: string) => void;
  onOpen: (id: string) => void;
  /** Replace the row with what the server returned. */
  onSaved: (listing: traderApi.Listing) => void;
  /** 409: someone else changed it — the list reloads. */
  onConflict: () => void;
  first: boolean;
  last: boolean;
}

/**
 * One product in the list card: photo, name, the price (tap it to edit price and stock in
 * place) with the stock beside it, and the «ظاهر للعملاء» switch. The rest of the row opens
 * the product. Only what is out of the ordinary gets a badge: paused, under review, none
 * left, few left. `first` / `last` round the card's corners.
 *
 * Saves send `expectedStock` so an order reserving stock meanwhile turns into
 * a 409 instead of silently overwriting the count.
 */
export const ListingRow = memo(function ListingRow({ listing, expanded, onToggleExpand, onOpen, onSaved, onConflict, first, last }: ListingRowProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const name = itemName(listing.item, locale);
  const image = firstImage(listing.item?.images);
  const [price, setPrice] = useState(String(toAmount(listing.supplierPrice)));
  const [stock, setStock] = useState(String(listing.stock));
  const [errors, setErrors] = useState<{ price?: string; stock?: string }>({});
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);

  // Reset the editor to server values when it opens or the row is refreshed.
  useEffect(() => {
    setPrice(String(toAmount(listing.supplierPrice)));
    setStock(String(listing.stock));
    setErrors({});
  }, [expanded, listing.supplierPrice, listing.stock]);

  const save = async () => {
    const p = parseDecimal(price);
    const s = parseWhole(stock);
    const errs: typeof errors = {};
    if (!Number.isFinite(p) || p <= 0) errs.price = t('trader.products.priceInvalid');
    if (Number.isNaN(s)) errs.stock = t('trader.products.stockInvalid');
    setErrors(errs);
    if (errs.price || errs.stock) return;
    const input: traderApi.UpdateListingInput = { expectedStock: listing.stock };
    if (p !== toAmount(listing.supplierPrice)) input.supplierPrice = p;
    if (s !== listing.stock) input.stock = s;
    if (input.supplierPrice === undefined && input.stock === undefined) {
      toast.info(t('trader.products.noChanges'));
      onToggleExpand(listing.id);
      return;
    }
    setSaving(true);
    try {
      const updated = await traderApi.updateListing(listing.id, input);
      const msg = priceGuardToast(updated.priceGuard, t, t('trader.products.saved'));
      toast.show(msg.text, msg.type);
      onSaved(updated);
      onToggleExpand(listing.id);
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
      if ((err as { status?: number })?.status === 409) onConflict();
    } finally {
      setSaving(false);
    }
  };

  const toggleLive = async (live: boolean) => {
    setToggling(true);
    try {
      const updated = await traderApi.updateListing(listing.id, { status: live ? 'ACTIVE' : 'INACTIVE' });
      toast.success(live ? t('trader.products.activated') : t('trader.products.paused'));
      onSaved(updated);
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setToggling(false);
    }
  };

  const lowStock = listing.stock <= LOW_STOCK;
  const underReview = listing.status === 'PENDING_REVIEW';
  const live = listing.status === 'ACTIVE';

  return (
    <View
      style={[
        { backgroundColor: c.card, overflow: 'hidden' },
        first && { borderTopStartRadius: radii.card, borderTopEndRadius: radii.card },
        last && { borderBottomStartRadius: radii.card, borderBottomEndRadius: radii.card },
      ]}
    >
      <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
        {/* The whole row opens the product; the price and the switch sit above it as controls of their own. */}
        <Pressable
          onPress={() => onOpen(listing.id)}
          accessibilityRole="button"
          accessibilityLabel={name}
          style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: c.background }]}
        />
        <View pointerEvents="none" style={!live && !underReview ? styles.off : undefined}>
          {image ? (
            <Image
              source={{ uri: assetUrl(image) ?? image }}
              style={[styles.photo, { backgroundColor: c.photo, borderColor: c.border }]}
              contentFit="contain"
              recyclingKey={image}
            />
          ) : (
            <View style={[styles.photo, styles.center, { backgroundColor: c.muted, borderColor: c.muted }]}>
              <Icon name="cube-outline" size={22} color={c.textMuted} />
            </View>
          )}
        </View>
        <View style={styles.main} pointerEvents="box-none">
          <Text variant="bodyStrong" numberOfLines={1} style={styles.name} importantForAccessibility="no" accessibilityElementsHidden>
            {name}
          </Text>
          <View style={styles.meta} pointerEvents="box-none">
            <Pressable
              onPress={() => onToggleExpand(listing.id)}
              accessibilityRole="button"
              accessibilityLabel={t('trader.products.quickEditA11y', { name })}
              accessibilityState={{ expanded }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={({ pressed }) => [styles.price, { borderBottomColor: c.tabInactive }, pressed && styles.pressed]}
            >
              <Price amount={listing.supplierPrice} currency={traderApi.STORE_CURRENCY} variant="label" style={styles.amount} currencyStyle={styles.currency} />
              <Icon name="create-outline" size={14} color={c.actionText} />
            </Pressable>
            {!live ? (
              <StatusBadge kind="listing" status={listing.status} size="sm" />
            ) : listing.stock === 0 ? (
              <Badge label={t('trader.products.outOfStock')} tone="danger" size="sm" />
            ) : lowStock ? (
              <Badge label={t('trader.products.remaining', { count: listing.stock })} tone="warning" size="sm" />
            ) : (
              <Text variant="small" numberOfLines={1} style={styles.flex}>
                {t('trader.products.stockShort', { count: listing.stock })}
              </Text>
            )}
          </View>
        </View>
        {!underReview ? (
          <Switch
            value={live}
            disabled={toggling}
            onValueChange={(v: boolean) => void toggleLive(v)}
            trackColor={{ true: c.success, false: c.tabInactive }}
            thumbColor={c.onAction}
            accessibilityRole="switch"
            accessibilityLabel={t('trader.products.toggleA11y', { name })}
            accessibilityState={{ checked: live, disabled: toggling }}
          />
        ) : null}
      </View>

      {expanded ? (
        <View style={styles.editor}>
          {underReview ? <Text variant="caption" tone="warning">{t('trader.products.reviewLocked')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Input
              containerStyle={{ flex: 1 }}
              label={t('trader.products.price', { currency: currencyLabel(traderApi.STORE_CURRENCY, locale) })}
              accessibilityLabel={t('trader.products.priceA11y', { name })}
              value={price}
              ltr
              autoFocus
              keyboardType="decimal-pad"
              selectTextOnFocus
              error={errors.price}
              onChangeText={(v: string) => setPrice(sanitizeDecimalInput(v, 2))}
              onSubmitEditing={() => void save()}
            />
            <Input
              containerStyle={{ flex: 1 }}
              label={t('trader.products.stock')}
              accessibilityLabel={t('trader.products.stockA11y', { name })}
              value={stock}
              ltr
              keyboardType="number-pad"
              selectTextOnFocus
              error={errors.stock}
              onChangeText={(v: string) => setStock(sanitizeWholeInput(v))}
              onSubmitEditing={() => void save()}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Button label={t('trader.products.save')} variant="electric" loading={saving} onPress={() => void save()} style={styles.flex} />
            <Button label={t('common.cancel')} variant="ghost" disabled={saving} onPress={() => onToggleExpand(listing.id)} />
          </View>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingVertical: 10, paddingHorizontal: 12 },
  photo: { width: 56, height: 56, borderRadius: radii.thumb, borderWidth: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.5 },
  main: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 15, lineHeight: 24, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  // A dashed line under the price says it is edited right here.
  price: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 26, borderBottomWidth: 1, borderStyle: 'dashed' },
  amount: { fontSize: 15, fontWeight: '700' },
  currency: { fontSize: 12 },
  pressed: { opacity: 0.6 },
  editor: { gap: 12, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 16 },
});
