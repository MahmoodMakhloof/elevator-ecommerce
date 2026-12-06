/** One completed project (photos + facts). Params: `id`. Public. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { assetUrl, Button, ErrorState, ImageViewer, Loading, Screen, Text, formatDate, projectsApi, useApi, useI18n } from '@montra/core';
import { galleryTitle } from '../../../src/features/projects/gallery/labels';
import { technicianRequestHref } from '../../../src/features/services/technicianRequest';

export default function ProjectGalleryItemScreen() {
  const { t, locale } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: p, error, loading, reload } = useApi((signal) => projectsApi.completedProject(String(id), signal), [id], { enabled: !!id });
  const [viewer, setViewer] = useState<number | null>(null);

  const header = <Stack.Screen options={{ title: t('projects.gallery.title') }} />;
  if (loading) {
    return (
      <Screen>
        {header}
        <Loading />
      </Screen>
    );
  }
  if (error || !p) {
    return (
      <Screen>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      {header}
      <Text variant="title" accessibilityRole="header">
        {galleryTitle(p, locale)}
      </Text>
      <Text variant="caption">
        {t('projects.gallery.facts', { place: p.governorate, floors: p.floors, count: p.elevatorsCount ?? 1 })}
        {p.completedAt ? ` · ${formatDate(p.completedAt, locale)}` : ''}
      </Text>
      {p.description ? <Text variant="body">{p.description}</Text> : null}
      <View style={styles.photos}>
        {p.images.map((src, i) => {
          const uri = assetUrl(src);
          return uri ? (
            <Pressable
              key={src + i}
              onPress={() => setViewer(i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('projects.gallery.photo', { n: i + 1 })}
            >
              <Image source={{ uri }} style={styles.photo} contentFit="cover" accessible={false} />
            </Pressable>
          ) : null;
        })}
      </View>
      <Button
        label={t('projects.gallery.cta')}
        variant="electric"
        icon="business-outline"
        onPress={() => router.push(technicianRequestHref({ service: 'installation' }))}
        fullWidth
      />
      <ImageViewer images={p.images} index={viewer} onClose={() => setViewer(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photos: { gap: 12 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 8 },
});
