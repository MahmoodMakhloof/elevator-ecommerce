/**
 * OWNER: agent "customer-store".
 * The catalogue filters the server applies over the whole catalogue, as one row of chips:
 * «متوفر الآن» (one tap), «الماركة» (a sheet with the brands that have products, searchable)
 * and «الترتيب» (recommended / newest). A picked chip says what was picked, with a cross to drop it.
 * On one shelf (`shelf`) its own choices lead: origin, power, size…, one chip each, and only the brands that stand on it.
 */

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Icon, Modal, SearchField, Text, storeApi, useApi, useI18n, useTheme } from '@montra/core';
import { productName } from '../lib/format';

export interface CatalogFilterValue {
  inStock: boolean;
  sort: storeApi.ItemSort;
  /** Brand slug (null: every brand). */
  brand: string | null;
  /** The shelf's choices picked («italian», «10-hp»): one of each kind. */
  choices: string[];
}

export const DEFAULT_FILTERS: CatalogFilterValue = { inStock: false, sort: 'recommended', brand: null, choices: [] };

/** The part of the server query these filters set. */
export const filterQuery = (v: CatalogFilterValue) => ({ inStock: v.inStock, sort: v.sort, brand: v.brand ?? undefined, facet: v.choices.join(',') || undefined });

export const isFiltered = (v: CatalogFilterValue) => v.inStock || !!v.brand || v.sort !== 'recommended' || v.choices.length > 0;

type Kind = storeApi.ShelfChoice['kind'];

/** The makers standing on a shelf, most products first: also those with too few for a choice of their own. */
export function shelfBrands(shelf: storeApi.Shelf): (storeApi.BrandRef & { id: string; productCount: number })[] {
  const seen = new Map<string, storeApi.BrandRef & { id: string; productCount: number }>();
  for (const { brand } of shelf.models) if (brand) seen.set(brand.slug, { ...brand, id: brand.slug, productCount: (seen.get(brand.slug)?.productCount ?? 0) + 1 });
  return [...seen.values()].sort((a, b) => b.productCount - a.productCount);
}

const SORTS: storeApi.ItemSort[] = ['recommended', 'newest'];

export function CatalogFilters({
  value,
  onChange,
  showSort = true,
  showBrand = true,
  shelf,
}: {
  value: CatalogFilterValue;
  onChange: (v: CatalogFilterValue) => void;
  showSort?: boolean;
  showBrand?: boolean;
  shelf?: storeApi.Shelf | null;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [sheet, setSheet] = useState<'brand' | 'sort' | Kind | null>(null);
  const [q, setQ] = useState('');
  const allBrands = useApi((signal) => storeApi.listBrands(signal), [], { enabled: showBrand && !shelf });
  const onShelf = useMemo(() => (shelf ? shelfBrands(shelf) : null), [shelf]);
  const brands = onShelf ?? allBrands.data;
  const kinds = useMemo(() => [...new Set((shelf?.facets ?? []).map((f) => f.kind))].filter((k) => k !== 'brand'), [shelf]);
  const choiceOf = (kind: Kind) => shelf?.facets.find((f) => f.kind === kind && value.choices.includes(f.slug));
  const pick = (kind: Kind, slug: string | null) => {
    const others = value.choices.filter((x) => shelf?.facets.find((f) => f.slug === x)?.kind !== kind);
    onChange({ ...value, choices: slug ? [...others, slug] : others });
  };
  const options = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (brands ?? [])
      .filter((b) => (b.productCount ?? 0) > 0)
      .filter((b) => !query || b.name.toLowerCase().includes(query) || (b.nameAr ?? '').includes(query))
      .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0));
  }, [brands, q]);
  // A link may carry the maker as a choice of the shelf («/categories/contactors/schneider»).
  const isBrand = (x: string) => shelf?.facets.some((f) => f.kind === 'brand' && f.slug === x) ?? false;
  const brand = value.brand ?? value.choices.find(isBrand) ?? null;
  const pickBrand = (next: string | null) => onChange({ ...value, brand: next, choices: value.choices.filter((x) => !isBrand(x)) });
  const picked = brands?.find((b) => b.slug === brand);
  const close = () => {
    setSheet(null);
    setQ('');
  };

  const option = (key: string, label: string, selected: boolean, onPress: () => void, first: boolean, note?: string) => (
    <Pressable
      key={key}
      onPress={() => {
        onPress();
        close();
      }}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.option, !first && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
    >
      <Text variant={selected ? 'bodyStrong' : 'body'} numberOfLines={1} style={[styles.flex, selected && { color: c.actionText }]}>
        {label}
      </Text>
      {note ? (
        <Text variant="small" tone="muted" tabular>
          {note}
        </Text>
      ) : null}
      {selected ? <Icon name="checkmark" size={20} color={c.actionText} /> : null}
    </Pressable>
  );

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {shelf ? null : <Chip label={t('store.filters.inStock')} selected={value.inStock} onPress={() => onChange({ ...value, inStock: !value.inStock })} style={styles.chip} />}
        {kinds.map((kind) => {
          const on = choiceOf(kind);
          return (
            <PickerChip
              key={kind}
              label={on ? (locale === 'ar' ? on.ar : on.en) : t(`store.kinds.${kind}`)}
              selected={!!on}
              onPress={() => setSheet(kind)}
              onClear={() => pick(kind, null)}
            />
          );
        })}
        {showBrand && (!onShelf || onShelf.length > 1) ? (
          <PickerChip
            label={picked ? productName(picked, locale) : t('store.filters.brand')}
            selected={!!brand}
            onPress={() => setSheet('brand')}
            onClear={() => pickBrand(null)}
          />
        ) : null}
        {showSort ? (
          <PickerChip
            label={value.sort === 'recommended' ? t('store.filters.sort') : t(`store.filters.${value.sort}`)}
            selected={value.sort !== 'recommended'}
            onPress={() => setSheet('sort')}
            onClear={() => onChange({ ...value, sort: 'recommended' })}
          />
        ) : null}
        {shelf ? <Chip label={t('store.filters.inStock')} selected={value.inStock} onPress={() => onChange({ ...value, inStock: !value.inStock })} style={styles.chip} /> : null}
      </ScrollView>

      {kinds.map((kind) => (
        <Modal key={kind} visible={sheet === kind} onClose={close} title={t(`store.kinds.${kind}`)}>
          <View accessibilityRole="radiogroup">
            {option('all', t('store.filters.all'), !choiceOf(kind), () => pick(kind, null), true)}
            {(shelf?.facets ?? [])
              .filter((f) => f.kind === kind)
              .map((f) => option(f.slug, locale === 'ar' ? f.ar : f.en, value.choices.includes(f.slug), () => pick(kind, f.slug), false, t('store.home.productCount', { count: f.count })))}
          </View>
        </Modal>
      ))}

      <Modal visible={sheet === 'sort'} onClose={close} title={t('store.filters.sort')}>
        <View accessibilityRole="radiogroup">
          {SORTS.map((s, i) => option(s, t(`store.filters.${s}`), value.sort === s, () => onChange({ ...value, sort: s }), i === 0))}
        </View>
      </Modal>
      <Modal visible={sheet === 'brand'} onClose={close} title={t('store.filters.brand')}>
        <View style={styles.sheet}>
          <SearchField
            value={q}
            onChangeText={setQ}
            placeholder={t('store.brands.filter')}
            clearLabel={t('store.search.clear')}
            containerStyle={{ borderWidth: 1, borderColor: c.borderStrong }}
          />
          <View accessibilityRole="radiogroup">
            {!q ? option('all', t('store.filters.allBrands'), !brand, () => pickBrand(null), true) : null}
            {options.map((b, i) =>
              option(b.id, productName(b, locale), b.slug === brand, () => pickBrand(b.slug), !!q && i === 0, t('store.home.productCount', { count: b.productCount ?? 0 })),
            )}
            {!options.length && !(allBrands.loading && !onShelf) ? (
              <Text variant="caption" center style={styles.none}>
                {t('store.brands.empty')}
              </Text>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** A chip that opens a sheet. */
function PickerChip({ label, selected, onPress, onClear }: { label: string; selected: boolean; onPress: () => void; onClear: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const on = theme.dark ? { bg: c.text, fg: c.ink } : { bg: c.ink, fg: c.onInk };
  const fg = selected ? on.fg : c.text;
  return (
    <View style={[styles.picker, styles.chip, { borderRadius: theme.radius.md, borderColor: selected ? on.bg : c.borderStrong, backgroundColor: selected ? on.bg : c.card }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} style={({ pressed }) => [styles.pickerMain, pressed && styles.pressed]}>
        <Text variant="label" numberOfLines={1} style={{ color: fg, fontSize: 13 }}>
          {label}
        </Text>
        {selected ? null : <Icon name="chevron-down" size={16} color={c.textMuted} />}
      </Pressable>
      {selected ? (
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={`${t('store.search.clear')}: ${label}`} hitSlop={{ top: 4, bottom: 4, right: 8, left: 8 }} style={styles.pickerClear}>
          <Icon name="close" size={16} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { gap: 8, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center' },
  chip: { minHeight: 44 },
  picker: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5 },
  pickerMain: { minHeight: 41, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 },
  pickerClear: { minHeight: 41, justifyContent: 'center', paddingEnd: 12 },
  sheet: { gap: 8 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  none: { paddingVertical: 24 },
  pressed: { opacity: 0.7 },
});
