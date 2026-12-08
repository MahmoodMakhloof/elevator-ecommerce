/**
 * «أعمال سابقة» (v11 roles): the provider's proof photos, one block per service
 * (name, caption, a row of photos that open full screen). Used on the public
 * profile (every offered service) and in an offer sheet (the job's service only).
 * Data comes from the API as-is: hidden photos are never sent.
 */

import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ImageViewer, Text, assetUrl, localizedName, useI18n, useTheme, type servicesApi } from '@montra/core';

export function WorkGallery({ groups, showService = true }: { groups: servicesApi.WorkGroup[]; showService?: boolean }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [open, setOpen] = useState<{ images: string[]; index: number } | null>(null);
  if (!groups.length) return null;
  return (
    <View style={styles.gap}>
      {groups.map((g) => {
        const images = g.photos.map((p) => p.url);
        const name = localizedName(g.category, locale);
        return (
          <View key={g.category.id} style={styles.gapSm}>
            {showService ? <Text variant="label">{name}</Text> : null}
            {g.caption ? (
              <Text variant="caption" tone="muted">
                {g.caption}
              </Text>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
              {g.photos.map((p, i) => (
                <Pressable
                  key={p.id}
                  onPress={() => setOpen({ images, index: i })}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={t('services.works.photoA11y', { service: name, index: i + 1, count: images.length })}
                >
                  <Image
                    source={{ uri: assetUrl(p.url) ?? p.url }}
                    style={[styles.photo, { borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }]}
                    accessibilityIgnoresInvertColors
                  />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        );
      })}
      <ImageViewer images={open?.images ?? []} index={open ? open.index : null} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 16 },
  gapSm: { gap: 6 },
  row: { flexDirection: 'row', gap: 8 },
  photo: { width: 120, height: 90 },
});
