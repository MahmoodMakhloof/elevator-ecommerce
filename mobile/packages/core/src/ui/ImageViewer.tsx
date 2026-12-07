/**
 * Full-screen photo viewer (swipe between photos). Plain RN Modal + paging
 * FlatList: no gesture/zoom library, keeping the native footprint small.
 * Photos are shown on black whatever the theme, like every gallery app.
 */

import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assetUrl } from '../config';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { Text } from './Text';

const ON_BLACK = '#FFFFFF';

export interface ImageViewerProps {
  /** Remote paths ("/uploads/x.webp"), full URLs or local file URIs. */
  images: string[];
  /** Index to open at; null hides the viewer. */
  index: number | null;
  onClose: () => void;
}

export function ImageViewer({ images, index, onClose }: ImageViewerProps) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(0);
  const visible = index !== null && images.length > 0;

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={onClose} onShow={() => setCurrent(index ?? 0)} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.root}>
        {/* Mounted only while visible so initialScrollIndex applies on every open. */}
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
              <View
                style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
                accessible
                accessibilityRole="image"
                accessibilityLabel={t('common.viewer.photo', { index: i + 1, total: images.length })}
              >
                <Image source={{ uri: assetUrl(item) ?? item }} style={{ width, height: height * 0.85 }} contentFit="contain" />
              </View>
            )}
          />
        ) : null}
        <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.viewer.close')} style={styles.close}>
            <Icon name="close" size={26} color={ON_BLACK} />
          </Pressable>
          {images.length > 1 ? <Text style={styles.counter}>{t('common.viewer.counter', { index: current + 1, total: images.length })}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  bar: { position: 'absolute', top: 0, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  close: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  counter: { color: ON_BLACK, fontWeight: '600' },
});
