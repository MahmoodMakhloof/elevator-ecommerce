import { memo, useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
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
  localizedName,
  toast,
  traderApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { radii, shadow } from '../../business/dense/tokens';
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
}

/**
 * Product row with an inline quick editor (price + stock) and a live switch.
 * Saves send `expectedStock` so an order reserving stock meanwhile turns into
 * a 409 instead of silently overwriting the count.
 */
export const ListingRow = memo(function ListingRow({ listing, expanded, onToggleExpand, onOpen, onSaved, onConflict }: ListingRowProps) {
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

  return (
    <View
      style={[
        { borderRadius: radii.card, backgroundColor: c.card },
        // v2: a shadow, or (while quick-editing) the action border — never both.
        expanded ? { borderWidth: 1.5, borderColor: c.action } : shadow(1, c.ink),
      ]}
    >
      {/* Clip the pressed fill and the editor to the card's corners; the shadow stays on the outer view (iOS). */}
      <View style={{ borderRadius: radii.card, overflow: 'hidden' }}>
      <Pressable
        onPress={() => onOpen(listing.id)}
        accessibilityRole="button"
        accessibilityLabel={name}
        style={({ pressed }) => ({ flexDirection: 'row', gap: theme.spacing.md, padding: theme.spacing.md, backgroundColor: pressed ? c.background : 'transparent', borderTopStartRadius: radii.card, borderTopEndRadius: radii.card })}
      >
        {image ? (
          <Image source={{ uri: assetUrl(image) ?? image }} style={{ width: 56, height: 56, borderRadius: radii.thumb, backgroundColor: c.muted }} contentFit="cover" recyclingKey={image} />
        ) : (
          <View style={{ width: 56, height: 56, borderRadius: radii.thumb, backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="cube-outline" size={22} color={c.textMuted} />
          </View>
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {name}
          </Text>
          <Text variant="small" numberOfLines={1}>
            {[localizedName(listing.item?.category, locale), listing.item?.brand].filter(Boolean).join(' · ')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm }}>
            <Price amount={listing.supplierPrice} currency={traderApi.STORE_CURRENCY} variant="label" style={{ fontWeight: '700' }} currencyStyle={{ fontSize: 12 }} />
            <Text variant="small" tone={lowStock ? 'warning' : 'muted'}>
              {t('trader.products.stockValue', { count: listing.stock })}
            </Text>
            {listing.stock === 0 ? <Badge label={t('trader.products.outOfStock')} tone="danger" /> : lowStock ? <Badge label={t('trader.products.lowStock')} tone="warning" /> : null}
          </View>
          <StatusBadge kind="listing" status={listing.status} />
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
        <Button
          label={t('trader.products.quickEdit')}
          icon={expanded ? 'chevron-up' : 'create-outline'}
          variant="ghost"
          size="sm"
          accessibilityLabel={t('trader.products.quickEditA11y', { name })}
          onPress={() => onToggleExpand(listing.id)}
        />
        <View style={{ flex: 1 }} />
        {!underReview ? (
          <Switch
            value={listing.status === 'ACTIVE'}
            disabled={toggling}
            onValueChange={(v: boolean) => void toggleLive(v)}
            trackColor={{ true: c.success, false: c.borderStrong }}
            accessibilityRole="switch"
            accessibilityLabel={t('trader.products.toggleA11y', { name })}
            accessibilityState={{ checked: listing.status === 'ACTIVE', disabled: toggling }}
          />
        ) : null}
      </View>

      {expanded ? (
        <View style={{ gap: theme.spacing.md, padding: theme.spacing.md, borderTopWidth: 1, borderTopColor: c.divider, backgroundColor: c.background, borderBottomStartRadius: radii.card, borderBottomEndRadius: radii.card }}>
          {underReview ? <Text variant="caption" tone="warning">{t('trader.products.reviewLocked')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Input
              containerStyle={{ flex: 1 }}
              label={t('trader.products.price', { currency: currencyLabel(traderApi.STORE_CURRENCY, locale) })}
              accessibilityLabel={t('trader.products.priceA11y', { name })}
              value={price}
              ltr
              keyboardType="decimal-pad"
              selectTextOnFocus
              error={errors.price}
              onChangeText={(v: string) => setPrice(sanitizeDecimalInput(v, 2))}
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
          <Button label={t('trader.products.save')} icon="checkmark" variant="electric" loading={saving} onPress={() => void save()} />
        </View>
      ) : null}
      </View>
    </View>
  );
});
