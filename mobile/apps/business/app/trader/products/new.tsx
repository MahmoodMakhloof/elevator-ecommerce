/**
 * OWNER: agent "business-trader" — Add a listing (camera-first).
 * Params: optional `itemId` to preselect (from an approved item request or a "similar item").
 *
 * Listings attach the trader's price/stock to an admin-owned catalog item, so
 * "adding a product" = search the catalog (GET /supplier/listings/available-items?search=&limit=200,
 * items I have not listed yet; the search runs on the server, debounced) and price it (POST /supplier/listings). Items
 * missing from the catalog go through an item request (with photos) instead.
 * After a create the screen stays open to add the next item quickly, like the portal.
 */

import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Icon,
  Input,
  Loading,
  Screen,
  Text,
  assetUrl,
  currencyLabel,
  localizedName,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { priceGuardToast } from '../../../src/features/trader/products/listingLogic';
import { SearchBar } from '../../../src/features/trader/shared/SearchBar';
import { Section } from '../../../src/features/trader/shared/Section';
import { actionErrorMessage } from '../../../src/features/trader/shared/errors';
import { firstImage, itemName, matchesQuery, parseDecimal, parseWhole, sanitizeDecimalInput, sanitizeWholeInput } from '../../../src/features/trader/shared/format';

/** The server caps each answer at this; search narrows it down. */
const MAX_RESULTS = traderApi.AVAILABLE_ITEMS_LIMIT;
/** Wait for a typing pause before asking the server (weak networks). */
const SEARCH_DEBOUNCE_MS = 400;

function CatalogRow({ item, onPress }: { item: traderApi.CatalogItem; onPress: () => void }) {
  const { locale } = useI18n();
  const theme = useTheme();
  const image = firstImage(item.images);
  const name = itemName(item, locale);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        padding: theme.spacing.sm,
        minHeight: 56,
        borderRadius: theme.radius.md,
        backgroundColor: pressed ? theme.colors.muted : theme.colors.card,
        borderWidth: 1,
        borderColor: theme.colors.border,
      })}
    >
      {image ? (
        <Image source={{ uri: assetUrl(image) ?? image }} style={{ width: 44, height: 44, borderRadius: theme.radius.sm, backgroundColor: theme.colors.muted }} contentFit="cover" recyclingKey={image} />
      ) : (
        <View style={{ width: 44, height: 44, borderRadius: theme.radius.sm, backgroundColor: theme.colors.muted, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="cube-outline" size={20} color={theme.colors.textMuted} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text variant="body" numberOfLines={2}>{name}</Text>
        <Text variant="small" numberOfLines={1}>{[localizedName(item.category, locale), item.brand].filter(Boolean).join(' · ')}</Text>
      </View>
      <Icon name="chevron-forward" size={18} color={theme.colors.textMuted} flipRTL />
    </Pressable>
  );
}

export default function NewListingScreen() {
  const { itemId: preselect } = useLocalSearchParams<{ itemId?: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);
  const { data, error, loading, fetching, reload, setData } = useApi(
    () => traderApi.availableItems({ search, limit: MAX_RESULTS }),
    [search],
  );
  const [picked, setPicked] = useState<traderApi.CatalogItem | null>(null);
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [lead, setLead] = useState('0');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [errors, setErrors] = useState<{ price?: string; stock?: string; lead?: string }>({});
  const [saving, setSaving] = useState(false);

  // Preselect once the catalog is loaded (?itemId=…).
  useEffect(() => {
    if (data && preselect && !picked) {
      const hit = data.find((i) => i.id === preselect);
      if (hit) setPicked(hit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, preselect]);

  const results = useMemo(() => {
    const list = data ?? [];
    const hits = query.trim() ? list.filter((i) => matchesQuery(query, i.name, i.nameAr, i.brand, i.category?.name, i.category?.nameAr)) : list;
    return hits.slice(0, MAX_RESULTS);
  }, [data, query]);

  const title = <Stack.Screen options={{ title: t('trader.screens.newProduct') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!data) return <Screen padded={false}>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  if (!data.length && !search && !query.trim()) {
    return (
      <Screen padded={false}>
        {title}
        <EmptyState
          icon="checkmark-done-outline"
          title={t('trader.products.noAvailableItems')}
          message={t('trader.products.noAvailableHint')}
          action={{ label: t('trader.itemRequests.new'), onPress: () => router.replace('/trader/item-requests/new'), icon: 'add' }}
        />
      </Screen>
    );
  }

  if (!picked) {
    return (
      <Screen padded={false}>
        {title}
        <FlatList
          data={results}
          keyExtractor={(i: traderApi.CatalogItem) => i.id}
          renderItem={({ item }: { item: traderApi.CatalogItem }) => <CatalogRow item={item} onPress={() => setPicked(item)} />}
          contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={12}
          ListHeaderComponent={
            <View style={{ gap: theme.spacing.sm, paddingBottom: theme.spacing.sm }}>
              <Text variant="subheading">{t('trader.products.pickItem')}</Text>
              <Text variant="caption">{t('trader.products.pickItemHint')}</Text>
              <SearchBar value={query} onChange={setQuery} placeholder={t('trader.products.searchCatalog')} />
              {fetching || query.trim() !== search ? <Loading inline /> : data.length < MAX_RESULTS ? <Text variant="small">{t('trader.products.catalogCount', { count: data.length })}</Text> : null}
            </View>
          }
          ListEmptyComponent={<EmptyState icon="search-outline" title={t('trader.products.noMatchTitle')} message={t('trader.products.noAvailableHint')} />}
          ListFooterComponent={
            <Button label={t('trader.products.itemRequestsLink')} variant="ghost" icon="add-circle-outline" onPress={() => router.push('/trader/item-requests/new')} style={{ marginTop: theme.spacing.md }} />
          }
        />
      </Screen>
    );
  }

  const create = async () => {
    const p = parseDecimal(price);
    const s = stock.trim() ? parseWhole(stock) : 0;
    const l = lead.trim() ? parseWhole(lead) : 0;
    const errs: typeof errors = {};
    if (!Number.isFinite(p) || p <= 0) errs.price = t('trader.products.priceInvalid');
    if (Number.isNaN(s)) errs.stock = t('trader.products.stockInvalid');
    if (Number.isNaN(l)) errs.lead = t('trader.products.leadInvalid');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const created = await traderApi.createListing({ itemId: picked.id, supplierPrice: p, stock: s, leadTimeDays: l, status });
      const msg = priceGuardToast(created.priceGuard, t, t('trader.products.addAnother'));
      toast.show(msg.text, msg.type);
      // Stay here for the next item: drop the one just listed from the catalog.
      setData((prev) => prev?.filter((i) => i.id !== picked.id));
      setPicked(null);
      setPrice('');
      setStock('');
      setLead('0');
      setStatus('ACTIVE');
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll footer={<Button label={t('trader.products.create')} icon="add" variant="electric" size="lg" fullWidth loading={saving} onPress={() => void create()} />}>
      {title}
      <Section>
        <CatalogRow item={picked} onPress={() => setPicked(null)} />
        <Button label={t('trader.products.changeItem')} variant="ghost" size="sm" icon="swap-horizontal" onPress={() => setPicked(null)} style={{ alignSelf: 'flex-start' }} />
      </Section>
      <Section title={t('trader.products.details')} icon="pricetag-outline">
        <Input
          label={t('trader.products.price', { currency: currencyLabel(traderApi.STORE_CURRENCY, locale) })}
          value={price}
          ltr
          keyboardType="decimal-pad"
          autoFocus
          error={errors.price}
          onChangeText={(v: string) => setPrice(sanitizeDecimalInput(v, 2))}
        />
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Input containerStyle={{ flex: 1 }} label={t('trader.products.stock')} value={stock} ltr keyboardType="number-pad" placeholder="0" error={errors.stock} onChangeText={(v: string) => setStock(sanitizeWholeInput(v))} />
          <Input containerStyle={{ flex: 1 }} label={t('trader.products.leadTime')} value={lead} ltr keyboardType="number-pad" error={errors.lead} onChangeText={(v: string) => setLead(sanitizeWholeInput(v))} />
        </View>
        <Text variant="label">{t('trader.products.startStatus')}</Text>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }} accessibilityRole="radiogroup">
          <Chip label={t('trader.status.listing.ACTIVE')} selected={status === 'ACTIVE'} onPress={() => setStatus('ACTIVE')} />
          <Chip label={t('trader.status.listing.INACTIVE')} selected={status === 'INACTIVE'} onPress={() => setStatus('INACTIVE')} />
        </View>
      </Section>
    </Screen>
  );
}
