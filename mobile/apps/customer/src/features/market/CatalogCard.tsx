/**
 * v11 decision 4: a catalog-linked request line. The catalog identity (name,
 * catalog photo, category, link to the item) is LOCKED: shown here as a card
 * with the «من كتالوج مونترا» lock chip, never as an editable title field or a
 * photo in the editable gallery. What the customer may change (quantity,
 * condition, note, extra photos) sits next to it on the screen that uses it.
 *
 * `onUnlink` (single request) asks for a different part instead: the form
 * becomes a free request. `onRemove` (batch line) drops the line.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Icon, Text, assetUrl, useI18n, useTheme } from '@montra/core';
import { ProductImage } from '../store/components/ProductImage';

interface Props {
  name: string;
  image?: string | null;
  /** Opens the catalog item (its id or slug). */
  itemKey?: string | null;
  onRemove?: () => void;
  onUnlink?: () => void;
}

export function CatalogCard({ name, image, itemKey, onRemove, onUnlink }: Props) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const open = itemKey ? () => router.push({ pathname: '/shop/item/[id]', params: { id: itemKey } }) : undefined;

  return (
    <View style={[styles.card, { backgroundColor: c.muted, borderRadius: theme.radius.lg }]}>
      <View style={styles.row}>
        <Pressable onPress={open} disabled={!open} accessibilityRole={open ? 'link' : undefined} accessibilityLabel={t('market.catalog.a11y', { name })}>
          <ProductImage uri={assetUrl(image)} size={64} />
        </Pressable>
        <View style={styles.body}>
          <Badge label={t('market.catalog.chip')} icon="lock-closed-outline" tone="primary" size="sm" />
          <Text variant="label" numberOfLines={2}>
            {name}
          </Text>
        </View>
        {onRemove ? (
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={t('market.catalog.remove', { name })}
            hitSlop={4}
            style={styles.iconBtn}
          >
            <Icon name="trash-outline" size={20} color={c.danger} />
          </Pressable>
        ) : null}
      </View>
      <Text variant="small" tone="muted">
        {t('market.catalog.locked')}
      </Text>
      {onUnlink ? (
        <Pressable onPress={onUnlink} accessibilityRole="button" style={styles.link}>
          <Icon name="swap-horizontal-outline" size={18} color={c.actionText} />
          <Text variant="label" style={{ color: c.actionText }}>
            {t('market.catalog.other')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { flex: 1, gap: 6, alignItems: 'flex-start' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
});
