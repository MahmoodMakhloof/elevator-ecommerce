/**
 * Bulk pricing (web /dashboard/listings/quick-edit): edit price and stock of
 * many listings in one list, or move every shown price by a percentage, then
 * review (dry run: the same price guard as one edit or an Excel import) and
 * save. Only changed rows are sent (POST /supplier/listings/bulk, ≤ 1000 per
 * request). One line per product: name, price, stock, under one pair of column titles.
 */

import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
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
  elevation,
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
  const c = theme.colors;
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
    <View style={styles.tools}>
      <SearchBar value={search} onChange={setSearch} placeholder={t('trader.products.searchPlaceholder')} />
      {/* Every shown price by a percentage: up or down, the number, apply. */}
      <Card style={styles.adjust}>
        <Text variant="label">{t('trader.bulk.adjustTitle', { count: shown.length })}</Text>
        <SegmentedTabs
          options={[
            { key: 'up', label: t('trader.bulk.increase') },
            { key: 'down', label: t('trader.bulk.decrease') },
          ]}
          value={direction}
          onChange={setDirection}
        />
        <View style={styles.line}>
          <Input
            containerStyle={styles.flex}
            placeholder={t('trader.bulk.percent')}
            accessibilityLabel={t('trader.bulk.percent')}
            value={percent}
            ltr
            keyboardType="decimal-pad"
            onChangeText={(v: string) => setPercent(sanitizeDecimalInput(v, 2))}
          />
          <Button label={t('trader.bulk.apply')} variant="outline" icon="calculator-outline" onPress={applyPercent} />
        </View>
      </Card>
      {/* The two columns under it, named once. */}
      <View style={styles.columns}>
        <Text variant="small" tone="muted" style={styles.flex} numberOfLines={1}>
          {t('trader.bulk.product')}
        </Text>
        <Text variant="small" tone="muted" style={styles.priceField} numberOfLines={1}>
          {t('trader.products.price', { currency: cur })}
        </Text>
        <Text variant="small" tone="muted" style={styles.stockField} numberOfLines={1}>
          {t('trader.products.stock')}
        </Text>
      </View>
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
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        renderItem={({ item: r, index }: { item: BulkRow; index: number }) => {
          const changed = isChanged(r);
          const err = changed ? rowError(r) : null;
          const name = names[r.itemId] ?? r.itemId;
          const first = index === 0;
          const last = index === shown.length - 1;
          const round = theme.radius.lg;
          return (
            <View
              style={[
                { backgroundColor: c.card, borderTopStartRadius: first ? round : 0, borderTopEndRadius: first ? round : 0, borderBottomStartRadius: last ? round : 0, borderBottomEndRadius: last ? round : 0 },
                elevation(1),
              ]}
            >
              <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                <View style={styles.line}>
                  <Text variant="label" numberOfLines={2} style={[styles.flex, changed && { color: c.actionText }]}>
                    {name}
                  </Text>
                  <Input
                    containerStyle={styles.priceField}
                    accessibilityLabel={t('trader.products.priceA11y', { name })}
                    value={r.editPrice}
                    ltr
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    inputStyle={[styles.field, err === 'price' && { borderColor: c.danger }]}
                    onChangeText={(v: string) => edit(r.itemId, { editPrice: sanitizeDecimalInput(v, 2) })}
                  />
                  <Input
                    containerStyle={styles.stockField}
                    accessibilityLabel={t('trader.products.stockA11y', { name })}
                    value={r.editStock}
                    ltr
                    keyboardType="number-pad"
                    selectTextOnFocus
                    inputStyle={[styles.field, err === 'stock' && { borderColor: c.danger }]}
                    onChangeText={(v: string) => edit(r.itemId, { editStock: sanitizeWholeInput(v) })}
                  />
                </View>
                {err ? (
                  <Text variant="small" tone="danger">
                    {t(err === 'price' ? 'trader.products.priceInvalid' : 'trader.products.stockInvalid')}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16 },
  tools: { gap: 12, paddingBottom: 8 },
  adjust: { gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  columns: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  row: { paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  flex: { flex: 1 },
  priceField: { width: 104 },
  stockField: { width: 72 },
  field: { textAlign: 'center' },
});
