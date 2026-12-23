/**
 * OWNER: agent "customer-store".
 * expo-image with memory+disk caching, so scrolling back up a long catalogue
 * never re-downloads pictures on a metered connection. The photo sits on white
 * (the catalogue's photos do), with a hairline when it is a thumbnail (`size`).
 * Falls back to a neutral icon when the product has no photo.
 */

import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Icon, useTheme } from '@montra/core';

export interface ProductImageProps {
  uri: string | null | undefined;
  size?: number;
  style?: StyleProp<ViewStyle>;
  contentFit?: 'cover' | 'contain';
  accessibilityLabel?: string;
  /** Size of the no-photo icon, for big frames (the product page) where the card default looks blank. */
  iconSize?: number;
}

export function ProductImage({ uri, size, style, contentFit = 'contain', accessibilityLabel, iconSize }: ProductImageProps) {
  const theme = useTheme();
  const box: ViewStyle = {
    width: size ?? '100%',
    height: size ?? '100%',
    borderRadius: size && size <= 80 ? theme.radius.sm : theme.radius.md,
    borderWidth: size && uri ? 1 : 0,
    borderColor: theme.colors.border,
    backgroundColor: uri ? theme.colors.photo : theme.colors.muted,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  };
  return (
    <View style={[box, style]} accessible={!!accessibilityLabel} accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: '100%', height: '100%' }}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          recyclingKey={uri}
          transition={150}
        />
      ) : (
        <Icon name="cube-outline" size={iconSize ?? (size ? Math.max(18, size / 2.5) : 36)} color={theme.colors.textMuted} />
      )}
    </View>
  );
}
