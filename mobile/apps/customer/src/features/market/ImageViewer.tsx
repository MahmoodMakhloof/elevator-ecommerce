/**
 * Full-screen photo viewer (swipe between photos). Plain RN Modal + paging
 * FlatList: no gesture/zoom library, keeping the native footprint small.
 */

import { FlatList, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import { assetUrl, Icon, Text, useI18n } from '@montra/core';

interface Props {
  images: string[];
  /** Index to open at; null hides the viewer. */
  index: number | null;
  onClose: () => void;
}

export function ImageViewer({ images, index, onClose }: Props) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(0);
  const visible = index !== null && images.length > 0;

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={onClose} onShow={() => setCurrent(index ?? 0)}>
      {/* Photos are shown on black whatever the theme, like every gallery app. */}
      <View style={styles.root}>
        {visible ? (
          <FlatList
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
              <Image
                source={{ uri: assetUrl(item) ?? item }}
                style={{ width, height }}
                contentFit="contain"
                accessibilityLabel={t('common.a11y.openImage', { index: i + 1 })}
              />
            )}
          />
        ) : null}
        <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.a11y.close')}
            style={styles.close}
          >
            <Icon name="close" size={28} color="#FFFFFF" />
          </Pressable>
          {images.length > 1 ? (
            <Text style={styles.counter}>{t('market.viewer.counter', { index: current + 1, total: images.length })}</Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  bar: { position: 'absolute', top: 0, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 12 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  counter: { color: '#FFFFFF', fontWeight: '600' },
});
