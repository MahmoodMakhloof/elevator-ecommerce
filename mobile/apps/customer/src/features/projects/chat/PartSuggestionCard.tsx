import { router, type Href } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Icon, Price, Text, assetUrl, localizedName, projectsApi, useI18n, useTheme } from '@montra/core';

/**
 * A part the assistant suggests. Tapping opens the store item page owned by
 * the customer-store agent (`/shop/item/[id]`, per AGENTS.md routes), where
 * the price, stock and add-to-cart live — the chat does not duplicate the cart.
 */
export function PartSuggestionCard({ part }: { part: projectsApi.ChatPart }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const name = localizedName(part, locale);
  const img = assetUrl(part.image);
  const priced = Number(part.price) > 0;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: part.itemId } } as Href)}
      accessibilityRole="button"
      accessibilityLabel={t('projects.assistant.openPart', { name })}
      style={({ pressed }) => [
        styles.card,
        { borderColor: c.border, backgroundColor: pressed ? c.muted : c.card, borderRadius: theme.radius.lg, gap: theme.spacing.sm },
      ]}
    >
      <View style={[styles.img, { backgroundColor: img ? c.photo : c.muted, borderRadius: theme.radius.md }]}>
        {img ? <Image source={{ uri: img }} style={styles.img} accessibilityIgnoresInvertColors /> : <Icon name="cube-outline" size={24} color={c.textMuted} />}
      </View>
      <Text variant="label" numberOfLines={2}>
        {name}
      </Text>
      {priced ? <Price amount={part.price} currency={projectsApi.DEFAULT_CURRENCY} variant="label" tone="primary" /> : <Text variant="small">{t('projects.picker.priceOnRequest')}</Text>}
      <Text variant="small" tone={part.inStock ? 'success' : 'muted'}>
        {part.inStock ? t('projects.assistant.inStock') : t('projects.assistant.outOfStock')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 156, padding: 10, borderWidth: 1 },
  img: { width: '100%', height: 96, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
