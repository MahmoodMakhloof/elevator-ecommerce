/**
 * «تصفح أيضًا»: where the product's own size, origin and maker lead: its shelf, already narrowed to all like it. As on the
 * web product page. Nothing while loading or without a shelf (non-critical).
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Chip, localizedName, SectionHeader, storeApi, useApi, useI18n } from '@montra/core';

export function ItemChoices({ itemId, shelfSlug }: { itemId: string; shelfSlug?: string }) {
  const { t, locale } = useI18n();
  const { data: shelf } = useApi((signal) => storeApi.getShelf(shelfSlug ?? '', signal), [shelfSlug], { enabled: !!shelfSlug });
  if (!shelf) return null;
  const mine = shelf.models.find((m) => m.id === itemId)?.facets ?? [];
  const choices = shelf.facets.filter((f) => mine.includes(f.slug));
  const open = (f: storeApi.ShelfChoice) => router.push({ pathname: '/shop/category/[id]', params: { id: shelf.shelf.slug, facet: f.slug } });
  return (
    <View style={styles.section}>
      <SectionHeader title={t('store.item.browse')} />
      <View style={styles.chips}>
        {choices.map((f) => (
          <Chip key={f.slug} label={`${locale === 'ar' ? f.ar : f.en} (${f.count})`} onPress={() => open(f)} style={styles.chip} />
        ))}
        <Chip label={`${localizedName(shelf.shelf, locale)} (${shelf.total})`} onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: shelf.shelf.slug } })} style={styles.chip} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, paddingHorizontal: 16, paddingTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44 },
});
