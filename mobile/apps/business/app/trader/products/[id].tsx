/**
 * OWNER: agent "business-trader" — Edit a listing.
 * Params: `id` listing id
 *
 * PATCH /supplier/listings/:id (price, stock with expectedStock guard, lead time, status),
 * GET …/price-history, DELETE (400 while in an active order — the server message is shown).
 */

import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import {
  Button,
  ErrorState,
  Input,
  Loading,
  Price,
  Screen,
  Text,
  assetUrl,
  currencyLabel,
  formatDate,
  localizedName,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { priceGuardToast } from '../../../src/features/trader/products/listingLogic';
import { InfoRow, Section } from '../../../src/features/trader/shared/Section';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';
import { confirmAction } from '../../../src/features/trader/shared/confirm';
import { actionErrorMessage, isConflict } from '../../../src/features/trader/shared/errors';
import { firstImage, itemName, parseDecimal, parseWhole, sanitizeDecimalInput, sanitizeWholeInput, toAmount } from '../../../src/features/trader/shared/format';
import { tOr } from '../../../src/features/trader/shared/tOr';

export default function TraderProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: listing, error, loading, reload, setData } = useApi(() => traderApi.getListing(String(id)), [id], { enabled: !!id });
  const history = useApi(() => traderApi.listingPriceHistory(String(id)).catch(() => [] as traderApi.ListingPriceHistoryEntry[]), [id], { enabled: !!id });
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [lead, setLead] = useState('');
  // «سعر الفنيين» (optional): price for verified technicians/companies; blank = none.
  const [pro, setPro] = useState('');
  const [errors, setErrors] = useState<{ price?: string; stock?: string; lead?: string; pro?: string }>({});
  const [busy, setBusy] = useState<'save' | 'toggle' | 'delete' | null>(null);

  useEffect(() => {
    if (!listing) return;
    setPrice(String(toAmount(listing.supplierPrice)));
    setStock(String(listing.stock));
    setLead(String(listing.leadTimeDays));
    setPro(listing.proPrice == null || toAmount(listing.proPrice) <= 0 ? '' : String(toAmount(listing.proPrice)));
  }, [listing]);

  const title = <Stack.Screen options={{ title: t('trader.screens.product') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!listing) return <Screen padded={false}>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const name = itemName(listing.item, locale);
  const image = firstImage(listing.item?.images);
  const cur = currencyLabel(traderApi.STORE_CURRENCY, locale);

  const save = async () => {
    const p = parseDecimal(price);
    const s = parseWhole(stock);
    const l = parseWhole(lead);
    const errs: typeof errors = {};
    if (!Number.isFinite(p) || p <= 0) errs.price = t('trader.products.priceInvalid');
    if (Number.isNaN(s)) errs.stock = t('trader.products.stockInvalid');
    if (Number.isNaN(l)) errs.lead = t('trader.products.leadInvalid');
    const proValue = pro.trim() ? parseDecimal(pro) : null;
    if (proValue !== null && (!Number.isFinite(proValue) || proValue <= 0 || proValue >= p)) errs.pro = t('trader.products.proPriceInvalid');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const input: traderApi.UpdateListingInput = { expectedStock: listing.stock };
    if (p !== toAmount(listing.supplierPrice)) input.supplierPrice = p;
    if (s !== listing.stock) input.stock = s;
    if (l !== listing.leadTimeDays) input.leadTimeDays = l;
    if (proValue !== (listing.proPrice == null ? null : toAmount(listing.proPrice))) input.proPrice = proValue;
    if (Object.keys(input).length === 1) {
      toast.info(t('trader.products.noChanges'));
      return;
    }
    setBusy('save');
    try {
      const updated = await traderApi.updateListing(listing.id, input);
      const msg = priceGuardToast(updated.priceGuard, t, t('trader.products.saved'));
      toast.show(msg.text, msg.type);
      setData(updated);
      void history.refresh();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
      if (isConflict(err)) void reload();
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (live: boolean) => {
    setBusy('toggle');
    try {
      const updated = await traderApi.updateListing(listing.id, { status: live ? 'ACTIVE' : 'INACTIVE' });
      toast.success(live ? t('trader.products.activated') : t('trader.products.paused'));
      setData(updated);
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirmAction({ title: t('trader.products.deleteConfirm'), message: t('trader.products.deleteBody'), confirmLabel: t('trader.products.delete'), destructive: true });
    if (!ok) return;
    setBusy('delete');
    try {
      await traderApi.deleteListing(listing.id);
      toast.success(t('trader.products.deleted'));
      router.back();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
      setBusy(null);
    }
  };

  return (
    <Screen
      scroll
      footer={<Button label={t('trader.products.save')} icon="checkmark" variant="electric" size="lg" fullWidth loading={busy === 'save'} disabled={busy !== null && busy !== 'save'} onPress={() => void save()} />}
    >
      {title}
      <Section>
        <View style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
          {image ? <Image source={{ uri: assetUrl(image) ?? image }} style={{ width: 72, height: 72, borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }} contentFit="cover" /> : null}
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="subheading">{name}</Text>
            <StatusBadge kind="listing" status={listing.status} />
          </View>
        </View>
        {listing.item?.category ? <InfoRow label={t('trader.products.category')} value={localizedName(listing.item.category, locale)} /> : null}
        {listing.item?.brand ? <InfoRow label={t('trader.products.brand')} value={listing.item.brand} /> : null}
        {listing.reservedStock > 0 ? <InfoRow label={t('trader.products.stock')} value={t('trader.products.reserved', { count: listing.reservedStock })} /> : null}
        {listing.status === 'PENDING_REVIEW' ? (
          <Text variant="caption" tone="warning">{t('trader.products.reviewLocked')}</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
            <Text variant="body" style={{ flex: 1 }}>{t('trader.products.activate')}</Text>
            <Switch
              value={listing.status === 'ACTIVE'}
              disabled={busy !== null}
              onValueChange={(v: boolean) => void toggle(v)}
              trackColor={{ true: theme.colors.success, false: theme.colors.borderStrong }}
              accessibilityRole="switch"
              accessibilityLabel={t('trader.products.toggleA11y', { name })}
              accessibilityState={{ checked: listing.status === 'ACTIVE' }}
            />
          </View>
        )}
      </Section>

      <Section title={t('trader.products.details')} icon="create-outline">
        <Input
          label={t('trader.products.price', { currency: cur })}
          value={price}
          ltr
          keyboardType="decimal-pad"
          error={errors.price}
          onChangeText={(v: string) => setPrice(sanitizeDecimalInput(v, 2))}
        />
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Input containerStyle={{ flex: 1 }} label={t('trader.products.stock')} value={stock} ltr keyboardType="number-pad" error={errors.stock} onChangeText={(v: string) => setStock(sanitizeWholeInput(v))} />
          <Input containerStyle={{ flex: 1 }} label={t('trader.products.leadTime')} value={lead} ltr keyboardType="number-pad" error={errors.lead} onChangeText={(v: string) => setLead(sanitizeWholeInput(v))} />
        </View>
        <Input
          label={t('trader.products.proPrice', { currency: cur })}
          hint={t('trader.products.proPriceHint')}
          value={pro}
          ltr
          keyboardType="decimal-pad"
          error={errors.pro}
          onChangeText={(v: string) => setPro(sanitizeDecimalInput(v, 2))}
        />
      </Section>

      <Section title={t('trader.products.priceHistory')} icon="trending-up-outline">
        {history.loading ? (
          <Loading inline />
        ) : !history.data?.length ? (
          <Text variant="caption">{t('trader.products.noHistory')}</Text>
        ) : (
          history.data.slice(0, 15).map((h) => (
            <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <Text variant="small" style={{ flex: 1 }}>{formatDate(h.createdAt, locale, true)}</Text>
              <Price amount={h.newPrice} currency={traderApi.STORE_CURRENCY} variant="label" />
              <Text variant="small" tone={h.verdict === 'OK' ? 'success' : h.verdict === 'WARN' ? 'warning' : 'danger'}>
                {tOr(t, `trader.products.historyVerdict.${h.verdict}`, h.verdict)}
              </Text>
            </View>
          ))
        )}
      </Section>

      <Button label={t('trader.products.delete')} icon="trash-outline" variant="ghost" loading={busy === 'delete'} disabled={busy !== null && busy !== 'delete'} onPress={() => void remove()} />
    </Screen>
  );
}
