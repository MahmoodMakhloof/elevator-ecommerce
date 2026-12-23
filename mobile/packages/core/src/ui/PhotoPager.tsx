import { useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { assetUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface PhotoPagerProps {
  /** Remote URLs/paths from the API. */
  images: string[];
  /** Height for a given screen width (default 4:3, capped at 420). */
  heightFor?: (width: number) => number;
  /** `contain` for product shots (whole part on white), `cover` for photos of the real thing. */
  fit?: 'cover' | 'contain';
  /** Room around a `contain` photo. */
  padding?: number;
  /** A tap on a photo (e.g. the full-screen viewer). */
  onPressImage?: (index: number) => void;
  labelFor?: (index: number, total: number) => string;
  /** Shown when there is no photo. */
  placeholder?: ReactNode;
}

const MAX_HEIGHT = 420;

/**
 * Full-width photos to swipe, with «2 / 5» over them (a paging FlatList, no carousel
 * dependency). The swipe direction follows the layout direction by itself. Put it at the top
 * of a `padded={false}` screen, edge to edge.
 */
export function PhotoPager({ images, heightFor, fit = 'cover', padding = 0, onPressImage, labelFor, placeholder }: PhotoPagerProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const height = heightFor ? heightFor(width) : Math.min(Math.round(width * 0.75), MAX_HEIGHT);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<string>>(null);
  const urls = images.map((i) => assetUrl(i) ?? i).filter(Boolean);

  if (!urls.length) {
    return (
      <View style={[styles.center, { width, height, backgroundColor: theme.colors.muted }]}>
        {placeholder ?? <Icon name="cube-outline" size={48} color={theme.colors.textMuted} />}
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: fit === 'contain' ? theme.colors.photo : theme.colors.muted }}>
      <FlatList
        ref={list}
        data={urls}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(u: string, i: number) => `${i}-${u}`}
        getItemLayout={(_: unknown, i: number) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e: { nativeEvent: { contentOffset: { x: number } } }) => setIndex(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / Math.max(1, width)))}
        renderItem={({ item, index: i }: { item: string; index: number }) => (
          <Pressable
            onPress={() => onPressImage?.(i)}
            disabled={!onPressImage}
            accessibilityRole={onPressImage ? 'imagebutton' : 'image'}
            accessibilityLabel={labelFor ? labelFor(i, urls.length) : t('common.a11y.openImage', { index: i + 1 })}
            style={{ width, height, padding }}
          >
            <Image source={{ uri: item }} style={styles.fill} contentFit={fit} transition={150} recyclingKey={item} />
          </Pressable>
        )}
      />
      {urls.length > 1 ? (
        <View pointerEvents="none" style={[styles.count, { backgroundColor: theme.colors.overlay }]}>
          <Text variant="small" tabular style={styles.countText}>
            {`${index + 1} / ${urls.length}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', bottom: 12, end: 12, minHeight: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center' },
  countText: { color: '#FFFFFF', fontWeight: '700', writingDirection: 'ltr' },
});
