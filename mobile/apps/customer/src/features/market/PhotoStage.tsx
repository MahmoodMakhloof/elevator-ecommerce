/**
 * T-Request photo hero: one 250 px ink-2 stage. Empty → a dashed frame with
 * the camera as the screen's hero action (and «من الصور»). With photos → the
 * chosen photo fills the stage, a strip of 56 px thumbnails (the shown one
 * ringed in signal), per-photo upload state, a dashed «+» tile, and «حذف».
 * Photos keep their reserved size while they load (no layout jumps, ق٧).
 */

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon, MAX_REQUEST_IMAGES, Text, useI18n, useReducedMotion, useTheme } from '@montra/core';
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
  /** Smaller stage (180) when the photos are extras next to a catalog card. */
  compact?: boolean;
}

const THUMB = 56;

export function PhotoStage({ photos, statusOf, onRetry, onRemove, onOpen, onCamera, onGallery, compact }: Props) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const { t } = useI18n();
  const c = theme.colors;
  const [shown, setShown] = useState(0);
  const canAdd = photos.length < MAX_REQUEST_IMAGES;

  // A new photo is shown as soon as it is taken; removing keeps the index valid.
  const prevCount = useRef(photos.length);
  useEffect(() => {
    const grew = photos.length > prevCount.current;
    prevCount.current = photos.length;
    setShown((i) => (grew ? photos.length - 1 : Math.min(i, Math.max(0, photos.length - 1))));
  }, [photos.length]);

  const stage = [styles.stage, compact && styles.stageCompact, { backgroundColor: c.ink2, borderRadius: theme.radius.xl }];

  if (!photos.length) {
    return (
      <View style={stage}>
        <Pressable
          onPress={onCamera}
          accessibilityRole="button"
          accessibilityLabel={t('journey.request.snap')}
          accessibilityHint={t('journey.request.snapHint')}
          style={({ pressed }) => [StyleSheet.absoluteFill, styles.center, styles.emptyCenter, pressed && !reduce ? { transform: [{ scale: 0.99 }] } : null]}
        >
          <View style={[styles.frame, { borderColor: 'rgba(255,255,255,0.35)', borderRadius: theme.radius.md }]} pointerEvents="none" />
          <View style={[styles.cameraCircle, { backgroundColor: c.action }]}>
            <Icon name="camera" size={32} color={c.onAction} />
          </View>
          <Text variant="bodyStrong" style={{ color: c.onInk }}>
            {t('journey.request.snap')}
          </Text>
          <Text variant="small" style={{ color: c.onInkMuted }} center>
            {t('journey.request.snapHint')}
          </Text>
        </Pressable>
        {/* A full-width bar gives the chip a definite width to measure in: an absolute box with
            only top/end let Android squeeze the label to «من». */}
        <View style={styles.galleryBar} pointerEvents="box-none">
          <Pressable
            onPress={onGallery}
            accessibilityRole="button"
            accessibilityLabel={t('market.new.gallery')}
            style={[styles.galleryLink, { backgroundColor: 'rgba(11,27,58,0.6)', borderRadius: theme.radius.md }]}
          >
            <Icon name="images-outline" size={18} color={c.onInk} />
            <Text variant="label" numberOfLines={1} style={[styles.galleryText, { color: c.onInk }]}>
              {t('market.new.gallery')}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const index = Math.min(shown, photos.length - 1);
  const current = photos[index];
  const s = statusOf(current);

  return (
    <View style={stage}>
      <Pressable
        onPress={() => (s === 'failed' ? onRetry(current.key) : onOpen(index))}
        accessibilityRole="imagebutton"
        accessibilityLabel={t('market.new.photoA11y', { index: index + 1, status: t(`journey.request.photo.${s}`) })}
        style={StyleSheet.absoluteFill}
      >
        <Image source={{ uri: current.localUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={reduce ? 0 : 200} recyclingKey={current.key} />
      </Pressable>
      <Pressable
        onPress={() => onRemove(current.key)}
        accessibilityRole="button"
        accessibilityLabel={t('journey.request.removePhoto', { index: index + 1 })}
        style={[styles.remove, { backgroundColor: 'rgba(11,27,58,0.6)', borderRadius: theme.radius.md }]}
      >
        <Icon name="trash-outline" size={20} color={c.onInk} />
      </Pressable>
      <View style={styles.strip}>
        {photos.map((p, i) => {
          const st = statusOf(p);
          return (
            <Pressable
              key={p.key}
              onPress={() => (st === 'failed' ? onRetry(p.key) : setShown(i))}
              accessibilityRole="imagebutton"
              accessibilityState={{ selected: i === index }}
              accessibilityLabel={st === 'failed' ? t('market.new.photoRetry', { index: i + 1 }) : t('market.new.photoA11y', { index: i + 1, status: t(`journey.request.photo.${st}`) })}
              style={[styles.thumb, { borderRadius: theme.radius.sm, borderColor: i === index ? c.signal : 'transparent', backgroundColor: c.ink }]}
            >
              <Image source={{ uri: p.localUri }} style={[styles.thumbImg, { borderRadius: theme.radius.sm - 2, opacity: st === 'done' ? 1 : 0.6 }]} contentFit="cover" recyclingKey={p.key} />
              {st !== 'done' ? (
                <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
                  {st === 'uploading' ? (
                    <ActivityIndicator color={c.onInk} size="small" />
                  ) : st === 'failed' ? (
                    <Icon name="refresh" size={20} color={c.onInk} />
                  ) : (
                    <Icon name="cloud-upload-outline" size={18} color={c.onInk} />
                  )}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {canAdd ? (
          <Pressable
            onPress={onCamera}
            onLongPress={onGallery}
            accessibilityRole="button"
            accessibilityLabel={t('journey.request.addPhoto')}
            accessibilityHint={t('journey.request.addPhotoHint')}
            style={[styles.thumb, styles.center, styles.add, { borderRadius: theme.radius.sm, borderColor: c.onInkFaint }]}
          >
            <Icon name="add" size={24} color={c.onInk} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 250, overflow: 'hidden' },
  stageCompact: { height: 180 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyCenter: { paddingTop: 40 },
  /* top 64 = under the «من الصور» chip (12 + 44 high + 8), so the chip never sits on the dashed border (M-17). */
  frame: { position: 'absolute', top: 64, bottom: 16, start: 16, end: 16, borderWidth: 2, borderStyle: 'dashed' },
  cameraCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  galleryBar: { position: 'absolute', top: 12, start: 12, end: 12, flexDirection: 'row', justifyContent: 'flex-end' },
  galleryLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, flexShrink: 0 },
  galleryText: { flexShrink: 0 },
  remove: { position: 'absolute', top: 12, end: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  strip: { position: 'absolute', bottom: 12, start: 12, end: 12, flexDirection: 'row', gap: 8 },
  thumb: { width: THUMB, height: THUMB, borderWidth: 2, overflow: 'hidden' },
  thumbImg: { width: '100%', height: '100%' },
  add: { borderWidth: 1.5, borderStyle: 'dashed' },
});
