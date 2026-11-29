import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Modal, Text, localizedName, useI18n, useTheme, type traderApi } from '@montra/core';
import { SearchBar } from '../shared/SearchBar';
import { matchesQuery } from '../shared/format';

/**
 * Category field + bottom-sheet picker. Subcategories are listed under their
 * parent; a parent without children is selectable itself (the API accepts any
 * category id, the portal only nudges towards subcategories).
 */
export function CategoryPicker({
  tree,
  value,
  onChange,
  error,
}: {
  tree: traderApi.CatalogCategory[];
  value: string | null;
  onChange: (id: string) => void;
  error?: string;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedName = useMemo(() => {
    for (const p of tree) {
      if (p.id === value) return localizedName(p, locale);
      const ch = p.children?.find((x) => x.id === value);
      if (ch) return `${localizedName(p, locale)} › ${localizedName(ch, locale)}`;
    }
    return null;
  }, [tree, value, locale]);

  const groups = useMemo(
    () =>
      tree
        .map((p) => {
          const kids = p.children ?? [];
          const parentHit = matchesQuery(query, p.name, p.nameAr);
          const options = kids.length ? kids.filter((k) => parentHit || matchesQuery(query, k.name, k.nameAr)) : parentHit ? [p] : [];
          return { parent: p, options };
        })
        .filter((g) => g.options.length),
    [tree, query],
  );

  const row = (cat: traderApi.CatalogCategory) => {
    const selected = cat.id === value;
    const name = localizedName(cat, locale);
    return (
      <Pressable
        key={cat.id}
        onPress={() => {
          onChange(cat.id);
          setOpen(false);
        }}
        accessibilityRole="radio"
        accessibilityLabel={name}
        accessibilityState={{ selected, checked: selected }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          minHeight: 48,
          paddingHorizontal: theme.spacing.sm,
          backgroundColor: pressed ? c.muted : 'transparent',
        })}
      >
        <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? c.primary : c.textMuted} />
        <Text variant="body" style={{ flex: 1 }}>
          {name}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{t('trader.itemRequests.category')}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('trader.itemRequests.category')}: ${selectedName ?? t('trader.itemRequests.categoryPick')}`}
        accessibilityHint={error ?? undefined}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          minHeight: 48,
          paddingHorizontal: 12,
          borderWidth: 1,
          borderRadius: theme.radius.md,
          borderColor: error ? c.danger : c.border,
          backgroundColor: c.card,
        }}
      >
        <Text variant="body" tone={selectedName ? 'default' : 'muted'} style={{ flex: 1 }} numberOfLines={1}>
          {selectedName ?? t('trader.itemRequests.categoryPick')}
        </Text>
        <Icon name="chevron-down" size={18} color={c.textMuted} />
      </Pressable>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : (
        <Text variant="caption">{t('trader.itemRequests.categoryHint')}</Text>
      )}
      <Modal visible={open} onClose={() => setOpen(false)} title={t('trader.itemRequests.categoryPick')}>
        <SearchBar value={query} onChange={setQuery} placeholder={t('trader.itemRequests.categorySearch')} />
        {groups.map((g) => (
          <View key={g.parent.id} style={{ gap: 2 }}>
            {(g.parent.children?.length ?? 0) > 0 ? (
              <Text variant="label" tone="muted" accessibilityRole="header" style={{ marginTop: theme.spacing.sm }}>
                {localizedName(g.parent, locale)}
              </Text>
            ) : null}
            {g.options.map(row)}
          </View>
        ))}
      </Modal>
    </View>
  );
}
