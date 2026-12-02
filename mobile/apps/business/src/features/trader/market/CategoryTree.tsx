import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, localizedName, useI18n, useTheme, type traderApi, listSeparator } from '@montra/core';
import { isCovered } from './categorySelection';

interface RowProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  indent?: boolean;
  bold?: boolean;
  onPress: () => void;
}

/** A checkbox row ≥ 48 dp; the whole row is the target. */
function CheckRow({ label, checked, disabled, hint, indent, bold, onPress }: RowProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={hint ? `${label}${listSeparator()}${hint}` : label}
      accessibilityState={{ checked, disabled }}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        minHeight: 48,
        paddingStart: indent ? theme.spacing.xl + theme.spacing.md : theme.spacing.sm,
        paddingEnd: theme.spacing.sm,
        opacity: disabled ? 0.6 : 1,
        backgroundColor: pressed ? c.muted : 'transparent',
      })}
    >
      <Icon name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? c.primary : c.textMuted} />
      <View style={{ flex: 1 }}>
        <Text variant={bold ? 'bodyStrong' : 'body'}>{label}</Text>
        {hint ? <Text variant="small">{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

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
