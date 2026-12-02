import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { assetUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ImageGridProps {
  /** Remote URLs/paths from the API or local file URIs. */
  images: string[];
  /** Tile size in dp. */
  size?: number;
  onPressImage?: (index: number) => void;
  /** Shows a remove button on each tile (editing a draft). */
  onRemove?: (index: number) => void;
  /** Shows an "add photo" tile at the end. */
  onAdd?: () => void;
  addLabel?: string;
  /** Per-tile overlay, e.g. uploading spinner state. */
  busyIndexes?: number[];
}

/** Wrapping grid of square thumbnails (request photos, offer images, documents). */
export function ImageGrid({ images, size = 88, onPressImage, onRemove, onAdd, addLabel, busyIndexes = [] }: ImageGridProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const tile = { width: size, height: size, borderRadius: theme.radius.md };

  return (
    <View style={styles.grid}>
      {images.map((uri, index) => (
        <View key={`${uri}-${index}`} style={tile}>
          <Pressable
            disabled={!onPressImage}
            onPress={() => onPressImage?.(index)}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('common.a11y.openImage', { index: index + 1 })}
          >
            <Image
              source={{ uri: assetUrl(uri) ?? uri }}
              style={[tile, { backgroundColor: theme.colors.muted, opacity: busyIndexes.includes(index) ? 0.5 : 1 }]}
              contentFit="cover"
              transition={150}
              recyclingKey={uri}
            />
          </Pressable>
          {onRemove ? (
            <Pressable
              onPress={() => onRemove(index)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.a11y.removeImage')}
              style={[styles.remove, { backgroundColor: theme.colors.overlay }]}
            >
              <Icon name="close" size={16} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>
      ))}
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={addLabel ?? t('common.media.addPhoto')}
          style={({ pressed }) => [
            tile,
            styles.add,
            { borderColor: theme.colors.borderStrong, backgroundColor: pressed ? theme.colors.muted : theme.colors.card },
          ]}
        >
          <Icon name="camera-outline" size={26} color={theme.colors.primary} />
          <Text variant="small" tone="primary" numberOfLines={1}>
            {addLabel ?? t('common.media.addPhoto')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  remove: { position: 'absolute', top: 4, end: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
});
