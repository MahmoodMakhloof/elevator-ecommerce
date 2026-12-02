/**
 * OWNER: agent "customer-store".
 * The catalogue filters the web offers: "in stock only" (decided server-side
 * over the whole catalogue) and sort (recommended / newest). Chips instead of
 * a filter sheet: two taps, no typing.
 */

import { ScrollView, StyleSheet } from 'react-native';
import { Chip, useI18n, type storeApi } from '@montra/core';

export interface CatalogFilterValue {
  inStock: boolean;
  sort: storeApi.ItemSort;
}

export const DEFAULT_FILTERS: CatalogFilterValue = { inStock: false, sort: 'recommended' };

export function CatalogFilters({ value, onChange, showSort = true }: { value: CatalogFilterValue; onChange: (v: CatalogFilterValue) => void; showSort?: boolean }) {
  const { t } = useI18n();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Chip label={t('store.filters.inStock')} selected={value.inStock} onPress={() => onChange({ ...value, inStock: !value.inStock })} />
      {showSort ? (
        <>
          <Chip label={t('store.filters.recommended')} selected={value.sort === 'recommended'} onPress={() => onChange({ ...value, sort: 'recommended' })} />
          <Chip label={t('store.filters.newest')} selected={value.sort === 'newest'} onPress={() => onChange({ ...value, sort: 'newest' })} />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
});
