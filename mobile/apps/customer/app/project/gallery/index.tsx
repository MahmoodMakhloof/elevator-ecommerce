/**
 * Projects gallery («مشاريع نفذناها», web /projects-gallery): elevators
 * Montra delivered, published by the admin (GET /client/completed-projects,
 * public). Each card opens /project/gallery/[id].
 */

import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { assetUrl, EmptyState, ErrorState, Loading, Screen, Text, projectsApi, useApi, useI18n, useTheme } from '@montra/core';
import { galleryTitle } from '../../../src/features/projects/gallery/labels';

export default function ProjectGalleryScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => projectsApi.completedProjects(signal), []);

  const header = <Stack.Screen options={{ title: t('projects.gallery.title') }} />;
  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <Loading />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {header}
      <FlatList
        data={data ?? []}
        keyExtractor={(p: projectsApi.CompletedProject) => p.id}
        contentContainerStyle={styles.list}
        refreshing={refreshing}
        onRefresh={refresh}
        ListEmptyComponent={<EmptyState icon="images-outline" title={t('projects.gallery.empty')} />}
        renderItem={({ item }: { item: projectsApi.CompletedProject }) => {
          const title = galleryTitle(item, locale);
          const cover = assetUrl(item.images[0]);
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/project/gallery/[id]', params: { id: item.id } })}
              accessibilityRole="button"
              accessibilityLabel={title}
              style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderRadius: theme.radius.lg }]}
            >
              {cover ? <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" accessible={false} /> : null}
              <View style={styles.body}>
                <Text variant="subheading" numberOfLines={2}>
                  {title}
                </Text>
                <Text variant="caption">
                  {t('projects.gallery.facts', { place: item.governorate, floors: item.floors, count: item.elevatorsCount ?? 1 })}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 12, flexGrow: 1 },
  card: { overflow: 'hidden', borderWidth: 1 },
  cover: { width: '100%', aspectRatio: 16 / 9 },
  body: { padding: 12, gap: 4 },
});
