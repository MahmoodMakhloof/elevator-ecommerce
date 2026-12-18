/**
 * OWNER: agent "customer-store".
 * Swipeable product photos with page dots. Paging FlatList (no carousel
 * dependency); getItemLayout lets a dot tap jump straight to a photo.
 * Swipe direction follows the layout direction in RTL automatically.
 */

import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { assetUrl, useI18n, useTheme } from '@montra/core';
import { ProductImage } from './ProductImage';

/** Square frame (ق٧), capped so a tablet does not get a screen-tall photo. */
const MAX_SIDE = 420;

export function ImageGallery({ images, name }: { images: string[]; name: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const side = Math.min(width, MAX_SIDE);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<string>>(null);
  const urls = images.map((i) => assetUrl(i)).filter((u): u is string => !!u);

  if (urls.length === 0) {
    return (
      <View style={[styles.frame, { width, height: side, backgroundColor: theme.colors.muted }]}>
        {/* Same «cube» placeholder as the product cards, sized for the big frame. */}
        <ProductImage uri={null} accessibilityLabel={name} iconSize={Math.round(side / 4)} />
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: theme.colors.muted }}>
      <FlatList
        ref={list}
        data={urls}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(u: string, i: number) => `${i}-${u}`}
        getItemLayout={(_: unknown, i: number) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e: { nativeEvent: { contentOffset: { x: number } } }) =>
          setIndex(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / Math.max(1, width)))
        }
        renderItem={({ item, index: i }: { item: string; index: number }) => (
          <View style={[styles.frame, { width, height: side }]}>
            <ProductImage uri={item} accessibilityLabel={t('store.item.photoOf', { index: i + 1, total: urls.length, name })} />
          </View>
        )}
      />
      {urls.length > 1 ? (
        <View style={styles.dots}>
          {urls.map((u, i) => (
            <Pressable
              key={`${i}-${u}`}
              onPress={() => {
                list.current?.scrollToIndex({ index: i, animated: true });
                setIndex(i);
              }}
              hitSlop={18}
              accessibilityRole="button"
              accessibilityLabel={t('common.a11y.openImage', { index: i + 1 })}
              accessibilityState={{ selected: i === index }}
              style={[styles.dot, { backgroundColor: i === index ? theme.colors.electric : theme.colors.borderStrong }]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { padding: 24 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
