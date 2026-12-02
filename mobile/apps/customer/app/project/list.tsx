/**
 * OWNER: agent "customer-projects" — All my projects (the Projects tab shows the latest three).
 * GET /projects is not paginated server-side; a customer has a handful of projects.
 */

import { router, Stack } from 'expo-router';
import { FlatList, RefreshControl } from 'react-native';
import { EmptyState, ErrorState, Loading, Screen, projectsApi, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ProjectCard } from '../../src/features/projects/project/ProjectCard';

export default function ProjectListScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => projectsApi.listProjects(signal), [], { enabled: signedIn });

  const body = !signedIn ? (
    <SignInPrompt />
  ) : loading ? (
    <Loading />
  ) : error ? (
    <ErrorState error={error} onRetry={reload} />
  ) : (
    <FlatList
      data={data ?? []}
      keyExtractor={(p: projectsApi.ProjectSummary) => p.id}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />}
      renderItem={({ item }: { item: projectsApi.ProjectSummary }) => (
        <ProjectCard project={item} onPress={() => router.push({ pathname: '/project/[id]', params: { id: item.id } })} />
      )}
      ListEmptyComponent={
        <EmptyState
          icon="business-outline"
          title={t('projects.list.empty')}
          message={t('projects.list.emptyHint')}
          action={{ label: t('projects.hub.newProject'), onPress: () => router.push('/project/new'), icon: 'add' }}
        />
      }
    />
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.projects') }} />
      {body}
    </Screen>
  );
}
