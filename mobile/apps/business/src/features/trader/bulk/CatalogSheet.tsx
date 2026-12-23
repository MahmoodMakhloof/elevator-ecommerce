/**
 * «أضف من كتالوج مونترا»: pick whole categories, and their items join the pricing list as blank
 * rows (the portal's picker in quick edit). The counts are the items the trader does not have yet.
 */

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, ErrorState, ListSkeleton, Modal, SearchField, Text, useI18n, useTheme } from '@montra/core';
import { CheckRow } from '../shared/CheckRow';
import { matchesQuery } from '../shared/format';
import type { CatalogGroup } from './bulkPricing';

/** Fewer categories than this fit in a glance: no search box. */
const SEARCH_FROM = 9;

export function CatalogSheet({
  visible,
  onClose,
  groups,
  error,
  onRetry,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  /** null while the catalog loads. */
  groups: CatalogGroup[] | null;
  error: unknown;
  onRetry: () => void;
  onAdd: (categoryIds: Set<string>) => void;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');

  // Every opening starts clean.
  useEffect(() => {
    if (!visible) return;
    setChosen(new Set());
    setSearch('');
  }, [visible]);

  const shown = useMemo(() => (groups ?? []).filter((g) => matchesQuery(search, g.name)), [groups, search]);
  const total = (groups ?? []).reduce((n, g) => n + g.items.length, 0);
  const count = (groups ?? []).reduce((n, g) => n + (chosen.has(g.id) ? g.items.length : 0), 0);
  const all = !!groups?.length && chosen.size === groups.length;

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  let body;
  if (error && !groups) body = <ErrorState error={error} onRetry={onRetry} />;
  else if (!groups) body = <ListSkeleton rows={6} height={40} />;
  else if (!groups.length)
    body = (
      <Text variant="body" center tone="muted" style={styles.nothing}>
        {t('trader.bulk.catalog.nothingLeft')}
      </Text>
    );
  else
    body = (
      <View>
        {groups.length >= SEARCH_FROM ? (
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder={t('trader.bulk.catalog.search')}
            accessibilityLabel={t('trader.bulk.catalog.search')}
            clearLabel={t('trader.common.clearSearch')}
            containerStyle={{ borderWidth: 1, borderColor: c.borderStrong, marginBottom: 8 }}
          />
        ) : null}
        {!search.trim() ? (
          <View style={[styles.row, { borderBottomColor: c.divider }]}>
            <CheckRow
              bold
              label={t('trader.bulk.catalog.all')}
              end={t('trader.bulk.catalog.items', { count: total })}
              checked={all}
              onPress={() => setChosen(all ? new Set() : new Set(groups.map((g) => g.id)))}
            />
          </View>
        ) : null}
        {shown.map((g) => (
          <View key={g.id} style={[styles.row, { borderBottomColor: c.divider }]}>
            <CheckRow label={g.name} end={t('trader.bulk.catalog.items', { count: g.items.length })} checked={chosen.has(g.id)} onPress={() => toggle(g.id)} />
          </View>
        ))}
        {!shown.length ? (
          <Text variant="body" center tone="muted" style={styles.nothing}>
            {t('trader.bulk.catalog.noMatch')}
          </Text>
        ) : null}
      </View>
    );

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('trader.bulk.catalog.link')}
      subtitle={t('trader.bulk.catalog.hint')}
      footer={
        groups?.length ? (
          <Button
            label={count ? t('trader.bulk.catalog.add', { count }) : t('trader.bulk.catalog.choose')}
            disabled={!count}
            fullWidth
            onPress={() => onAdd(chosen)}
          />
        ) : undefined
      }
    >
      {body}
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 1 },
  nothing: { paddingVertical: 24 },
});
