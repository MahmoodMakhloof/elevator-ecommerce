/**
 * A chosen part's own photos (a line of the batch quote, or a request for one product): 56 px thumbnails with their
 * upload state and one dashed «+» tile (camera or gallery). Tap a failed photo
 * to retry, any other to remove it (confirmed). The catalog photos are never
 * here: they are locked on the catalog card.
 */

import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon, Text, useI18n, useTheme } from '@montra/core';
import type { PhotoStatus } from '../../market/usePhotoUploads';
import type { DraftPhoto } from '../../market/draft';

interface Props {
  photos: DraftPhoto[];
  max: number;
  label: string;
  statusOf: (p: DraftPhoto) => PhotoStatus;
  onRetry: (key: string) => void;
  onRemove: (key: string) => void;
  onCamera: () => void;
  onGallery: () => void;
}

const THUMB = 56;

export function PhotoStrip({ photos, max, label, statusOf, onRetry, onRemove, onCamera, onGallery }: Props) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;

  const add = () =>
    Alert.alert(label, undefined, [
      { text: t('store.batch.photoCamera'), onPress: onCamera },
      { text: t('store.batch.photoGallery'), onPress: onGallery },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  const tap = (p: DraftPhoto, i: number) => {
    if (statusOf(p) === 'failed') {
      onRetry(p.key);
      return;
    }
    Alert.alert(t('store.batch.removePhoto', { index: i + 1 }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('store.batch.removePhotoConfirm'), style: 'destructive', onPress: () => onRemove(p.key) },
    ]);
  };

  return (
    <View style={styles.wrap}>
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <View style={styles.row}>
        {photos.map((p, i) => {
          const st = statusOf(p);
          return (
            <Pressable
              key={p.key}
              onPress={() => tap(p, i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={st === 'failed' ? t('market.new.photoRetry', { index: i + 1 }) : t('store.batch.removePhoto', { index: i + 1 })}
              style={[styles.thumb, { borderRadius: theme.radius.sm, backgroundColor: c.muted }]}
            >
              <Image source={{ uri: p.localUri }} style={[styles.img, { opacity: st === 'done' ? 1 : 0.6 }]} contentFit="cover" recyclingKey={p.key} />
              {st !== 'done' ? (
                <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
                  {st === 'uploading' ? (
                    <ActivityIndicator color={c.text} size="small" />
                  ) : (
                    <Icon name={st === 'failed' ? 'refresh' : 'cloud-upload-outline'} size={20} color={c.text} />
                  )}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {photos.length < max ? (
          <Pressable
            onPress={add}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={[styles.thumb, styles.center, styles.add, { borderRadius: theme.radius.sm, borderColor: c.borderStrong }]}
          >
            <Icon name="camera-outline" size={22} color={c.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: THUMB, height: THUMB, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderStyle: 'dashed' },
});
