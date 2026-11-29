import { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Text, assetUrl, useI18n } from '@montra/core';

/**
 * Full-screen photo viewer with horizontal paging. Built on RN Modal +
 * FlatList so no gallery/gesture dependency is added to the native build;
 * pinch-zoom is left to the OS share sheet if ever needed.
 */
export function ImageViewer({ images, index, onClose }: { images: string[]; index: number | null; onClose: () => void }) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(index ?? 0);
  const listRef = useRef<FlatList>(null);

  useEffect(() => {
    if (index !== null) setCurrent(index);
  }, [index]);

  return (
    <Modal visible={index !== null} transparent={false} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <FlatList
          ref={listRef}
          data={images}
          horizontal
          pagingEnabled
          initialScrollIndex={index ?? 0}
          getItemLayout={(_: unknown, i: number) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(uri: string, i: number) => `${uri}-${i}`}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e: { nativeEvent: { contentOffset: { x: number } } }) =>
            setCurrent(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / width))
          }
          renderItem={({ item, index: i }: { item: string; index: number }) => (
            <View
              style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('trader.request.photoA11y', { index: i + 1, total: images.length })}
            >
              <Image source={{ uri: assetUrl(item) ?? item }} style={{ width, height: height * 0.8 }} contentFit="contain" />
            </View>
          )}
        />
        <View
          style={{
            position: 'absolute',
            top: insets.top + 8,
            start: 0,
            end: 0,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 12,
          }}
        >
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('trader.request.closeViewer')}
            hitSlop={8}
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={26} color="#FFFFFF" />
          </Pressable>
          {images.length > 1 ? (
            <Text variant="label" style={{ color: '#FFFFFF' }}>
              {`${current + 1} / ${images.length}`}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
