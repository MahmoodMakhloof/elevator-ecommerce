/**
 * Draft photo tiles with per-photo upload state (spinner, check, retry) and
 * the two "add" tiles (camera first, gallery second). ImageGrid from core
 * has no failure/retry state, hence this screen-specific version.
 */

import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon, MAX_REQUEST_IMAGES, Text, useI18n, useTheme, type IconName } from '@montra/core';
import type { DraftPhoto } from './draft';
import type { PhotoStatus } from './usePhotoUploads';

interface Props {
  photos: DraftPhoto[];
  statusOf: (p: DraftPhoto) => PhotoStatus;
  onRetry: (key: string) => void;
  onRemove: (key: string) => void;
  onOpen: (index: number) => void;
  onCamera: () => void;
  onGallery: () => void;
}

const SIZE = 92;

export function PhotoTiles({ photos, statusOf, onRetry, onRemove, onOpen, onCamera, onGallery }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const tile = { width: SIZE, height: SIZE, borderRadius: theme.radius.md };
  const canAdd = photos.length < MAX_REQUEST_IMAGES;

  const statusLabel = (s: PhotoStatus) =>
    t(
      s === 'done'
        ? 'market.new.photoDone'
        : s === 'uploading'
          ? 'market.new.photoUploading'
          : s === 'failed'
            ? 'market.new.photoFailed'
            : 'market.new.photoWaiting',
    );

  const addTile = (icon: IconName, label: string, onPress: () => void, strong: boolean) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        tile,
        styles.add,
        {
          borderColor: strong ? c.electric : c.borderStrong,
          backgroundColor: pressed ? c.muted : c.card,
        },
      ]}
    >
      <Icon name={icon} size={28} color={strong ? c.electric : c.primary} />
      <Text variant="small" style={{ color: strong ? c.electric : c.primary, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.grid}>
      {photos.map((p, index) => {
        const s = statusOf(p);
        return (
          <View key={p.key} style={tile}>
            <Pressable
              onPress={() => (s === 'failed' ? onRetry(p.key) : onOpen(index))}
              accessibilityRole="imagebutton"
              accessibilityLabel={
                s === 'failed'
                  ? t('market.new.photoRetry', { index: index + 1 })
                  : t('market.new.photoA11y', { index: index + 1, status: statusLabel(s) })
              }
            >
              <Image
                source={{ uri: p.localUri }}
                style={[tile, { backgroundColor: c.muted, opacity: s === 'done' ? 1 : 0.6 }]}
                contentFit="cover"
                transition={120}
                recyclingKey={p.key}
              />
              {s !== 'done' ? (
                <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
                  {s === 'uploading' ? (
                    <ActivityIndicator color={c.electric} />
                  ) : s === 'failed' ? (
                    <View style={[styles.badge, { backgroundColor: c.danger }]}>
                      <Icon name="refresh" size={20} color={c.onDanger} />
                    </View>
                  ) : (
                    <Icon name="cloud-upload-outline" size={22} color={c.text} />
                  )}
                </View>
              ) : (
                <View style={[styles.done, { backgroundColor: c.success }]} pointerEvents="none">
                  <Icon name="checkmark" size={12} color="#FFFFFF" />
                </View>
              )}
            </Pressable>
            <Pressable
              onPress={() => onRemove(p.key)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('common.a11y.removeImage')}
              style={[styles.remove, { backgroundColor: c.overlay }]}
            >
              <Icon name="close" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        );
      })}
      {canAdd ? addTile('camera', t('market.new.camera'), onCamera, true) : null}
      {canAdd ? addTile('images-outline', t('market.new.gallery'), onGallery, false) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  done: { position: 'absolute', bottom: 4, start: 4, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 4, end: 4, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
