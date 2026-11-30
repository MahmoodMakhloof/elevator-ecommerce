/**
 * Bulk pricing (web /dashboard/listings/quick-edit): edit price and stock of
 * many listings in one list, or move every shown price by a percentage, then
 * review (dry run: the same price guard as one edit or an Excel import) and
 * save. Only changed rows are sent (POST /supplier/listings/bulk, ≤ 1000 per
 * request). Pro prices («سعر الفنيين») stay per listing (product screen).
 */

import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Screen,
  SegmentedTabs,
  Text,
  currencyLabel,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { SearchBar } from '../../../src/features/trader/shared/SearchBar';
import { actionErrorMessage } from '../../../src/features/trader/shared/errors';
import { itemName, matchesQuery, parseDecimal, sanitizeDecimalInput, sanitizeWholeInput, toAmount } from '../../../src/features/trader/shared/format';
import { adjustPrice, changedRows, isChanged, rowError, type BulkRow } from '../../../src/features/trader/bulk/bulkPricing';

type Direction = 'up' | 'down';

export default function TraderBulkPricingScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const cur = currencyLabel(traderApi.STORE_CURRENCY, locale);
  const [rows, setRows] = useState<BulkRow[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const listings = useApi(async (signal) => {
    const list = await traderApi.listListings();
    if (!signal?.aborted) {
      setRows(list.map((l) => ({ itemId: l.itemId, price: toAmount(l.supplierPrice), stock: l.stock, editPrice: String(toAmount(l.supplierPrice)), editStock: String(l.stock) })));
      setNames(Object.fromEntries(list.map((l) => [l.itemId, itemName(l.item, locale)])));
    }
    return list;
  }, []);
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<Direction>('up');
  const [percent, setPercent] = useState('');
  const [preview, setPreview] = useState<traderApi.QuickEditPreview | null>(null);
  const [busy, setBusy] = useState<'preview' | 'save' | null>(null);

  const shown = useMemo(() => (rows ?? []).filter((r) => matchesQuery(search, names[r.itemId])), [rows, search, names]);
  const pending = useMemo(() => changedRows(rows ?? []), [rows]);
  const invalid = useMemo(() => (rows ?? []).filter((r) => isChanged(r) && rowError(r)).length, [rows]);

  const header = <Stack.Screen options={{ title: t('trader.bulk.title') }} />;
  if (listings.loading) return <Screen padded={false}>{header}<Loading /></Screen>;
  if (listings.error || !rows) return <Screen padded={false}>{header}<ErrorState error={listings.error} onRetry={listings.reload} /></Screen>;
  if (rows.length === 0) {
    return (
      <Screen padded={false}>
        {header}
        <EmptyState icon="cube-outline" title={t('trader.products.emptyTitle')} action={{ label: t('trader.products.add'), onPress: () => router.push('/trader/products/new'), icon: 'add' }} />
      </Screen>
    );
  }

  const edit = (itemId: string, patch: Partial<BulkRow>) => {
    setPreview(null);
    setRows((prev) => (prev ?? []).map((r) => (r.itemId === itemId ? { ...r, ...patch } : r)));
  };

  const applyPercent = () => {
    const pct = parseDecimal(percent);
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
      toast.error(t('trader.bulk.percentInvalid'));
      return;
    }
    const signed = direction === 'up' ? pct : -pct;
    const ids = new Set(shown.map((r) => r.itemId));
    setPreview(null);
    setRows((prev) =>
      (prev ?? []).map((r) => {
        if (!ids.has(r.itemId)) return r;
        const base = parseDecimal(r.editPrice);
        return { ...r, editPrice: String(adjustPrice(Number.isFinite(base) && base > 0 ? base : r.price, signed)) };
      }),
    );
    toast.success(t('trader.bulk.applied', { count: ids.size }));
  };

  const reset = () => {
    setPreview(null);
    setRows((prev) => (prev ?? []).map((r) => ({ ...r, editPrice: String(r.price), editStock: String(r.stock) })));
  };

  const review = async () => {
    if (!pending.length) {
      toast.info(t('trader.products.noChanges'));
      return;
    }
    setBusy('preview');
    try {
      setPreview(await traderApi.previewQuickEdit(pending.slice(0, traderApi.QUICK_EDIT_MAX_ROWS)));
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      let updated = 0;
      let flagged = 0;
      for (let i = 0; i < pending.length; i += traderApi.QUICK_EDIT_MAX_ROWS) {
        const res = await traderApi.saveQuickEdit(pending.slice(i, i + traderApi.QUICK_EDIT_MAX_ROWS));
        updated += (res.updated ?? 0) + (res.created ?? 0);
        flagged += res.flagged ?? 0;
      }
      toast.success(flagged ? t('trader.bulk.savedFlagged', { count: updated, flagged }) : t('trader.bulk.saved', { count: updated }));
      setPreview(null);
      void listings.reload();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const tools = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      <Text variant="caption">{t('trader.bulk.intro')}</Text>
      <SearchBar value={search} onChange={setSearch} placeholder={t('trader.products.searchPlaceholder')} />
      <Card style={{ gap: theme.spacing.sm }}>
        <Text variant="label">{t('trader.bulk.adjustTitle', { count: shown.length })}</Text>
        <SegmentedTabs
          options={[
            { key: 'up', label: t('trader.bulk.increase') },
            { key: 'down', label: t('trader.bulk.decrease') },
          ]}
          value={direction}
          onChange={setDirection}
        />
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'flex-end' }}>
          <Input
            containerStyle={{ flex: 1 }}
            label={t('trader.bulk.percent')}
            value={percent}
            ltr
            keyboardType="decimal-pad"
            onChangeText={(v: string) => setPercent(sanitizeDecimalInput(v, 2))}
          />
          <Button label={t('trader.bulk.apply')} variant="outline" icon="calculator-outline" onPress={applyPercent} />
        </View>
      </Card>
    </View>
  );

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ gap: theme.spacing.sm }}>
          {preview ? (
            <Text variant="caption" tone={preview.summary.review || preview.summary.errors ? 'warning' : 'muted'}>
              {t('trader.bulk.previewSummary', { ok: preview.summary.ok, warn: preview.summary.warn, review: preview.summary.review, errors: preview.summary.errors })}
            </Text>
          ) : null}
          {invalid ? (
            <Text variant="caption" tone="danger">
              {t('trader.bulk.invalidRows', { count: invalid })}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Button label={t('trader.bulk.reset')} variant="ghost" onPress={reset} disabled={!pending.length && !invalid} />
            <View style={{ flex: 1 }}>
              {preview ? (
                <Button label={t('trader.bulk.save', { count: pending.length })} variant="electric" icon="checkmark" loading={busy === 'save'} onPress={() => void save()} fullWidth />
              ) : (
                <Button label={t('trader.bulk.review', { count: pending.length })} variant="electric" icon="eye-outline" loading={busy === 'preview'} disabled={!pending.length} onPress={() => void review()} fullWidth />
              )}
            </View>
          </View>
        </View>
      }
    >
      {header}
      <FlatList
        data={shown}
        keyExtractor={(r: BulkRow) => r.itemId}
        ListHeaderComponent={tools}
        contentContainerStyle={{ padding: theme.spacing.md, gap: theme.spacing.sm }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        renderItem={({ item: r }: { item: BulkRow }) => {
          const err = isChanged(r) ? rowError(r) : null;
          const name = names[r.itemId] ?? r.itemId;
          return (
            <Card style={{ gap: theme.spacing.sm, borderColor: isChanged(r) ? theme.colors.electric : theme.colors.border }}>
              <Text variant="bodyStrong" numberOfLines={2}>
                {name}
              </Text>
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                <Input
                  containerStyle={{ flex: 1 }}
                  label={t('trader.products.price', { currency: cur })}
                  accessibilityLabel={t('trader.products.priceA11y', { name })}
                  value={r.editPrice}
                  ltr
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  error={err === 'price' ? t('trader.products.priceInvalid') : undefined}
                  onChangeText={(v: string) => edit(r.itemId, { editPrice: sanitizeDecimalInput(v, 2) })}
                />
                <Input
                  containerStyle={{ flex: 1 }}
                  label={t('trader.products.stock')}
                  accessibilityLabel={t('trader.products.stockA11y', { name })}
                  value={r.editStock}
                  ltr
                  keyboardType="number-pad"
                  selectTextOnFocus
                  error={err === 'stock' ? t('trader.products.stockInvalid') : undefined}
                  onChangeText={(v: string) => edit(r.itemId, { editStock: sanitizeWholeInput(v) })}
                />
              </View>
            </Card>
          );
        }}
      />
    </Screen>
  );
}
