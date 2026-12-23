/**
 * Bulk pricing (web /dashboard/listings/quick-edit): edit price and stock of
 * many listings in one list, or move every shown price by a percentage, then
 * review (dry run: the same price guard as one edit or an Excel import) and
 * save. Only changed rows are sent (POST /supplier/listings/bulk, ≤ 1000 per
 * request). One line per product: name, price, stock, under one pair of column titles.
 *
 * «أضف من كتالوج مونترا» adds whole categories as blank rows above the products, to price in
 * the same list; what stays blank is not sent. `?add=catalog` opens it at once (a new shop).
 * Typed prices live only on this screen, so leaving with unsaved ones asks first.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, type TextInput } from 'react-native';
import { Stack, router, useLocalSearchParams, useNavigation } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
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
import { confirmAction } from '../../../src/features/shared/confirm';
import { SearchBar } from '../../../src/features/trader/shared/SearchBar';
import { actionErrorMessage } from '../../../src/features/trader/shared/errors';
import { itemName, matchesQuery, parseDecimal, sanitizeDecimalInput, sanitizeWholeInput, toAmount } from '../../../src/features/trader/shared/format';
import { CatalogSheet } from '../../../src/features/trader/bulk/CatalogSheet';
import {
  adjustRows,
  bulkLines,
  catalogRows,
  changedRows,
  groupCatalog,
  isChanged,
  markSaved,
  mergeServerRows,
  rowError,
  type BulkLine,
  type BulkRow,
  type RowError,
} from '../../../src/features/trader/bulk/bulkPricing';

type Direction = 'up' | 'down';
/** Said under a row: what is still to type, or what was typed wrong. */
const ROW_NOTE: Record<Exclude<RowError, null>, string> = {
  noPrice: 'trader.bulk.needsPrice',
  noStock: 'trader.bulk.needsStock',
  price: 'trader.products.priceInvalid',
  stock: 'trader.products.stockInvalid',
};

export default function TraderBulkPricingScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const cur = currencyLabel(traderApi.STORE_CURRENCY, locale);
  const navigation = useNavigation();
  const { add } = useLocalSearchParams<{ add?: string }>();
  const [rows, setRows] = useState<BulkRow[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const listings = useApi(async (signal) => {
    const list = await traderApi.listListings();
    if (!signal?.aborted) {
      const mine = list.map((l) => ({ itemId: l.itemId, price: toAmount(l.supplierPrice), stock: l.stock, editPrice: String(toAmount(l.supplierPrice)), editStock: String(l.stock) }));
      setRows((prev) => mergeServerRows(prev, mine));
      setNames((prev) => ({ ...prev, ...Object.fromEntries(list.map((l) => [l.itemId, itemName(l.item, locale)])) }));
    }
    return list;
  }, []);

  // The Montra catalog, read once, the first time its sheet opens.
  const [picking, setPicking] = useState(add === 'catalog');
  const [asked, setAsked] = useState(add === 'catalog');
  const catalog = useApi((signal) => traderApi.catalogToPrice(signal), [], { enabled: asked });
  const entries = useMemo(
    () =>
      (catalog.data ?? []).map((i) => ({
        id: i.id,
        name: itemName(i, locale) || i.id,
        categoryId: i.category?.id ?? '',
        categoryName: itemName(i.category, locale) || t('trader.products.title'),
      })),
    [catalog.data, locale, t],
  );
  const categories = useMemo(() => new Map(entries.map((e) => [e.id, e.categoryName])), [entries]);
  const groups = useMemo(() => (catalog.data && rows ? groupCatalog(entries, new Set(rows.map((r) => r.itemId)), locale) : null), [catalog.data, entries, rows, locale]);
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<Direction>('up');
  const [percent, setPercent] = useState('');
  const [preview, setPreview] = useState<traderApi.QuickEditPreview | null>(null);
  const [busy, setBusy] = useState<'preview' | 'save' | null>(null);

  const shown = useMemo(() => (rows ?? []).filter((r) => matchesQuery(search, names[r.itemId])), [rows, search, names]);
  const lines = useMemo(() => bulkLines(shown, (id) => categories.get(id) ?? '', t('trader.bulk.mine')), [shown, categories, t]);
  const priced = useMemo(() => shown.filter((r) => !r.fromCatalog), [shown]);
  const pending = useMemo(() => changedRows(rows ?? []), [rows]);
  const invalid = useMemo(() => (rows ?? []).filter((r) => isChanged(r) && rowError(r)).length, [rows]);
  const dirty = pending.length > 0 || invalid > 0;

  // Guard leaving with unsaved prices (back button, swipe, header back), as the factory's price book does.
  useEffect(() => {
    if (!dirty) return;
    return navigation.addListener('beforeRemove', (e: { preventDefault: () => void; data: { action: unknown } }) => {
      e.preventDefault();
      void confirmAction({
        title: t('trader.bulk.leaveTitle'),
        message: t('trader.bulk.leaveBody'),
        confirmLabel: t('trader.bulk.leave'),
        destructive: true,
      }).then((ok) => {
        if (ok) navigation.dispatch(e.data.action);
      });
    });
  }, [dirty, navigation, t]);

  // The keyboard's «next» goes price → stock → the next row's price.
  const listRef = useRef<FlatList | null>(null);
  const fields = useRef(new Map<string, TextInput | null>());
  const field = (id: string, kind: 'price' | 'stock') => (el: TextInput | null) => void fields.current.set(`${kind}:${id}`, el);
  const focus = (kind: 'price' | 'stock', id: string | undefined) => (id ? fields.current.get(`${kind}:${id}`)?.focus() : undefined);
  const nextRow = (index: number) => {
    const next = lines.slice(index + 1).find((l) => 'row' in l);
    return next && 'row' in next ? next.row.itemId : undefined;
  };

  const openCatalog = () => {
    setAsked(true);
    setPicking(true);
  };
  const addFromCatalog = (chosen: Set<string>) => {
    const added = catalogRows(groups ?? [], chosen);
    setPicking(false);
    setSearch('');
    setPreview(null);
    setNames((prev) => ({ ...prev, ...Object.fromEntries((groups ?? []).flatMap((g) => (chosen.has(g.id) ? g.items.map((i) => [i.id, i.name]) : []))) }));
    setRows((prev) => [...(prev ?? []).filter((r) => r.fromCatalog), ...added, ...(prev ?? []).filter((r) => !r.fromCatalog)]);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const sheet = <CatalogSheet visible={picking} onClose={() => setPicking(false)} groups={groups} error={catalog.error} onRetry={() => void catalog.reload()} onAdd={addFromCatalog} />;

  const header = <Stack.Screen options={{ title: t('trader.bulk.title') }} />;
  if (listings.loading) return <Screen padded={false}>{header}<Loading /></Screen>;
  if (listings.error || !rows) return <Screen padded={false}>{header}<ErrorState error={listings.error} onRetry={listings.reload} /></Screen>;
  if (rows.length === 0) {
    return (
      <Screen padded={false}>
        {header}
        <EmptyState
          icon="cube-outline"
          title={t('trader.products.emptyTitle')}
          message={t('trader.bulk.catalog.emptyHint')}
          action={{ label: t('trader.bulk.catalog.link'), onPress: openCatalog, icon: 'albums-outline' }}
          secondaryAction={{ label: t('trader.products.add'), onPress: () => router.push('/trader/products/new'), icon: 'add' }}
        />
        {sheet}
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
    const ids = new Set(priced.map((r) => r.itemId));
    setPreview(null);
    setRows((prev) => adjustRows(prev ?? [], ids, signed));
    toast.success(t('trader.bulk.applied', { count: ids.size }));
  };

  const reset = () => {
    setPreview(null);
    setRows((prev) => (prev ?? []).map((r) => (r.fromCatalog ? { ...r, editPrice: '', editStock: '' } : { ...r, editPrice: String(r.price), editStock: String(r.stock) })));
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
      const failed = new Set<string>();
      for (let i = 0; i < pending.length; i += traderApi.QUICK_EDIT_MAX_ROWS) {
        const res = await traderApi.saveQuickEdit(pending.slice(i, i + traderApi.QUICK_EDIT_MAX_ROWS));
        updated += (res.updated ?? 0) + (res.created ?? 0);
        flagged += res.flagged ?? 0;
        for (const e of res.rowErrors ?? []) failed.add(e.itemId);
      }
      const saved = flagged ? t('trader.bulk.savedFlagged', { count: updated, flagged }) : t('trader.bulk.saved', { count: updated });
      if (failed.size) toast.error([updated ? saved : null, t('trader.bulk.savedFailed', { count: failed.size })].filter(Boolean).join(' '));
      else toast.success(saved);
      setPreview(null);
      // What was saved is a product now, whatever the quiet refresh below brings.
      setRows((prev) => markSaved(prev ?? [], pending, failed));
      void listings.refresh();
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
      {priced.length ? (
        <Card style={styles.adjust}>
          <Text variant="label">{t('trader.bulk.adjustTitle', { count: priced.length })}</Text>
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
      ) : null}
      <Pressable onPress={openCatalog} accessibilityRole="button" style={({ pressed }) => [styles.catalog, pressed && styles.pressed]}>
        <Icon name="albums-outline" size={18} color={c.actionText} />
        <Text variant="label" style={{ color: c.actionText }}>
          {t('trader.bulk.catalog.link')}
        </Text>
      </Pressable>
      {/* The two columns under it, named once. */}
      <View style={styles.columns}>
        <Text variant="small" tone="muted" style={styles.flex} numberOfLines={1}>
          {t('trader.bulk.product')}
        </Text>
        <Text variant="small" tone="muted" style={styles.priceField} numberOfLines={1}>
          {t('trader.products.price', { currency: currencyLabel(cur, locale) })}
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
            <Text variant="caption" tone="warning">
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
        ref={listRef}
        data={lines}
        keyExtractor={(l: BulkLine) => l.key}
        ListHeaderComponent={tools}
        ListEmptyComponent={<EmptyState icon="search-outline" title={t('trader.products.noMatchTitle')} message={t('trader.products.noMatchHint')} />}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        renderItem={({ item: line, index }: { item: BulkLine; index: number }) => {
          if ('title' in line) {
            return (
              <View style={[styles.title, index > 0 && styles.titleGap]}>
                <Text variant="label" style={styles.flex} numberOfLines={1}>
                  {line.title}
                </Text>
                <Text variant="small" tone="muted">
                  {t('trader.bulk.catalog.items', { count: line.count })}
                </Text>
              </View>
            );
          }
          const { row: r, first, last } = line;
          const changed = isChanged(r);
          const err = changed ? rowError(r) : null;
          const wrong = err === 'price' || err === 'stock';
          const name = names[r.itemId] ?? r.itemId;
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
                    ref={field(r.itemId, 'price')}
                    containerStyle={styles.priceField}
                    accessibilityLabel={t('trader.products.priceA11y', { name })}
                    value={r.editPrice}
                    ltr
                    keyboardType="decimal-pad"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => focus('stock', r.itemId)}
                    selectTextOnFocus
                    inputStyle={[styles.field, err === 'price' && { borderColor: c.danger }]}
                    onChangeText={(v: string) => edit(r.itemId, { editPrice: sanitizeDecimalInput(v, 2) })}
                  />
                  <Input
                    ref={field(r.itemId, 'stock')}
                    containerStyle={styles.stockField}
                    accessibilityLabel={t('trader.products.stockA11y', { name })}
                    value={r.editStock}
                    ltr
                    keyboardType="number-pad"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => focus('price', nextRow(index))}
                    selectTextOnFocus
                    inputStyle={[styles.field, err === 'stock' && { borderColor: c.danger }]}
                    onChangeText={(v: string) => edit(r.itemId, { editStock: sanitizeWholeInput(v) })}
                  />
                </View>
                {err ? (
                  <Text variant="small" tone={wrong ? 'danger' : 'warning'}>
                    {t(ROW_NOTE[err])}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
      />
      {sheet}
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
  catalog: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  titleGap: { paddingTop: 16 },
});
