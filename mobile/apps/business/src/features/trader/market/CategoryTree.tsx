import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, localizedName, useI18n, useTheme, type traderApi } from '@montra/core';
import { CheckRow } from '../shared/CheckRow';
import { isCovered } from './categorySelection';

const ParentBlock = memo(function ParentBlock({
  parent,
  selected,
  onToggle,
}: {
  parent: traderApi.CatalogCategory;
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const children = parent.children ?? [];
  const parentOn = selected.has(parent.id);
  const someChild = children.some((ch) => selected.has(ch.id));
  // Open by default when something inside is picked, so the trader sees why.
  const [open, setOpen] = useState(someChild);
  const name = localizedName(parent, locale);

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CheckRow label={name} checked={parentOn} bold onPress={() => onToggle(parent.id)} />
        {children.length ? (
          <Pressable
            onPress={() => setOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={open ? t('trader.settings.collapse', { name }) : t('trader.settings.expand', { name })}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {open
        ? children.map((ch) => (
            <CheckRow
              key={ch.id}
              indent
              label={localizedName(ch, locale)}
              checked={isCovered(selected, parent.id, ch.id)}
              disabled={parentOn}
              hint={parentOn ? t('trader.settings.coveredByParent') : undefined}
              onPress={() => onToggle(ch.id)}
            />
          ))
        : null}
    </View>
  );
});

/** Parent categories with expandable children; a checked parent covers (and locks) its children. */
export function CategoryTree({
  tree,
  selected,
  onToggle,
}: {
  tree: traderApi.CatalogCategory[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <View>
      {tree.map((p) => (
        <ParentBlock key={p.id} parent={p} selected={selected} onToggle={onToggle} />
      ))}
    </View>
  );
}
