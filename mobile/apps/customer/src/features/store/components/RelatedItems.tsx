/**
 * «منتجات مشابهة»: up to six items from the same category (GET /client/items
 * ?categoryId, limit 8, this item removed), as on the web product page. A
 * skeleton row while loading; nothing on error or when there are none
 * (non-critical, like the web).
 */

import { FlatList, StyleSheet, View } from 'react-native';
import { SectionHeader, SkeletonBox, storeApi, useApi, useI18n } from '@montra/core';
import { ITEM_CARD_HEIGHT, ItemCard } from './ItemCard';

const CARD_WIDTH = 168;

export function RelatedItems({ itemId, categoryId }: { itemId: string; categoryId: string }) {
  const { t } = useI18n();
  const { data, loading } = useApi((signal) => storeApi.listItems({ categoryId, limit: 8 }, signal), [categoryId], { enabled: !!categoryId });
  const items = (data?.items ?? []).filter((i) => i.id !== itemId).slice(0, 6);
  if (!loading && items.length === 0) return null;
  return (
    <View style={styles.gap}>
      <View style={styles.pad}>
        <SectionHeader title={t('store.item.related')} />
      </View>
      {loading ? (
        <View style={[styles.row, styles.pad]}>
          {[0, 1].map((i) => (
            <SkeletonBox key={i} width={CARD_WIDTH} height={ITEM_CARD_HEIGHT} />
          ))}
        </View>
      ) : (
        <FlatList
          horizontal
          data={items}
          keyExtractor={(i: storeApi.StoreItem) => i.id}
          renderItem={({ item }: { item: storeApi.StoreItem }) => (
            <View style={styles.card}>
              <ItemCard item={item} />
            </View>
          )}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.row, styles.pad]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  pad: { paddingHorizontal: 16 },
  row: { gap: 12, flexDirection: 'row' },
  card: { width: CARD_WIDTH },
});
