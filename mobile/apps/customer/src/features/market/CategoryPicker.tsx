/**
 * Optional category. "Not sure" is the first, default choice: a wrong
 * category would hide the request from traders who have the part, while no
 * category sends it to every trader in the country.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Icon, Loading, Modal, Text, errorMessage, shelfPicture, useApi, useI18n, useTheme } from '@montra/core';
import { ProductImage } from '../store/components/ProductImage';
import { categoryName, findCategory, getCategories } from './categories';

interface Props {
  value: string;
  onChange: (id: string) => void;
}

export function CategoryPicker({ value, onChange }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const { data, error, loading, reload } = useApi(() => getCategories(), []);
  const c = theme.colors;
  const selected = value && data ? findCategory(data, value) : null;
  const display = selected ? categoryName(selected, locale) : t('market.new.categoryAll');

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
  };

  const row = (id: string, label: string, indent: boolean, image?: string | null) => {
    const active = id === value;
    return (
      <Pressable
        key={id || 'all'}
        onPress={() => pick(id)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          styles.row,
          { paddingStart: indent ? 12 : 4, backgroundColor: pressed ? c.muted : 'transparent' },
        ]}
      >
        {indent ? <ProductImage uri={shelfPicture(image)} size={40} /> : null}
        <Text variant={indent ? 'body' : 'bodyStrong'} style={styles.flex}>
          {label}
        </Text>
        {active ? <Icon name="checkmark" size={20} color={c.electric} /> : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.wrap}>
      <Text variant="label">{t('market.new.categoryLabel')}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('market.new.categoryLabel')}: ${display}`}
        style={({ pressed }) => [
          styles.field,
          { minHeight: theme.touchSize, borderColor: c.border, borderRadius: theme.radius.md, backgroundColor: pressed ? c.muted : c.card },
        ]}
      >
        <Icon name="grid-outline" size={18} color={c.textMuted} />
        <Text variant="body" numberOfLines={1} style={styles.flex}>
          {display}
        </Text>
        <Icon name="chevron-down" size={16} color={c.textMuted} />
      </Pressable>

      <Modal visible={open} onClose={() => setOpen(false)} title={t('market.new.categoryLabel')}>
        {row('', t('market.new.categoryAll'), false)}
        <Text variant="caption">{t('market.new.categoryAllHint')}</Text>
        {loading ? <Loading inline /> : null}
        {error ? (
          <View style={styles.error}>
            <Text variant="caption" tone="danger">
              {`${t('market.new.categoryFailed')} ${errorMessage(error, t)}`}
            </Text>
            <Button label={t('common.retry')} variant="outline" size="sm" icon="refresh" onPress={() => void reload()} />
          </View>
        ) : null}
        {(data ?? []).map((parent) => (
          <View key={parent.id}>
            {row(parent.id, categoryName(parent, locale), false)}
            {(parent.children ?? []).map((ch) => row(ch.id, categoryName(ch, locale), true, ch.image))}
          </View>
        ))}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 12 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingEnd: 4 },
  error: { gap: 8, alignItems: 'flex-start' },
});
