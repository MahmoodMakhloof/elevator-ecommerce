/**
 * OWNER: agent "customer-projects" — «المشروعات» section (opened from Home,
 * docs/UX_IA.md §1): elevator projects (the free BOM tool), plus the price
 * calculator and the projects gallery that live under it.
 *
 * Was the Projects tab hub. Its other parts moved with the IA: Cabin Studio is
 * its own Home section, Montra installation/maintenance sits under «اطلب فني»,
 * tenders are a Home section, the assistant is in «الرسائل», and every "my …"
 * list is a filter in «طلباتي».
 *
 * Guests run the BOM tool locally; previews of "my" projects appear once signed in.
 */

import { router, Stack, type Href } from 'expo-router';
import { View } from 'react-native';
import { ErrorState, Loading, Screen, Text, formatDate, projectsApi, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { hrefToPath, useRequireAuth } from '../../src/lib/auth';
import { HubSection } from '../../src/features/projects/hub/HubSection';
import { HubPreviewRow } from '../../src/features/projects/hub/HubPreviewRow';
import { projectRef } from '../../src/features/projects/shared/labels';

const PREVIEW = 3;
const go = (href: unknown) => router.push(href as Href);

export default function ProjectsSectionScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const requireAuth = useRequireAuth();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => projectsApi.listProjects(signal), [], { enabled: signedIn });

  /** Account-only destinations open sign-in first, then continue to the destination. */
  const authed = (href: unknown) => () => {
    if (requireAuth(hrefToPath(href))) go(href);
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={signedIn ? () => void refresh() : undefined}>
      <Stack.Screen options={{ title: t('nav.sections.projects.title') }} />
      <Text variant="caption">{t('projects.hub.projectsHint')}</Text>

      {!signedIn ? (
        <View style={{ paddingVertical: theme.spacing.sm }}>
          <SignInPrompt message={t('projects.hub.guestHint')} />
        </View>
      ) : null}


      {signedIn && loading ? <Loading inline /> : null}
      {signedIn && error && !data ? <ErrorState error={error} onRetry={reload} /> : null}

      <HubSection
        icon="business-outline"
        title={t('projects.hub.projects')}
        subtitle={t('nav.sections.projects.hint')}
        // Guests run the free BOM tool locally (project/tool); signed-in users save a project.
        action={{ label: t('projects.hub.newProject'), onPress: signedIn ? authed('/project/new') : () => go('/project/tool') }}
        seeAll={data?.length ? { label: t('common.seeAll'), onPress: () => go('/project/list') } : undefined}
      >
        {data?.slice(0, PREVIEW).map((p) => (
          <HubPreviewRow
            key={p.id}
            title={p.name}
            subtitle={`${projectRef(p.id)} · ${formatDate(p.createdAt, locale)}`}
            kind="project"
            status={p.status}
            onPress={() => go({ pathname: '/project/[id]', params: { id: p.id } })}
          />
        ))}
      </HubSection>

      <HubSection
        icon="calculator-outline"
        title={t('projects.calculator.title')}
        subtitle={t('projects.calculator.hubHint')}
        action={{ label: t('projects.calculator.open'), icon: 'calculator-outline', variant: 'outline', onPress: () => go('/project/calculator') }}
      />

      <HubSection
        icon="images-outline"
        title={t('projects.gallery.title')}
        subtitle={t('projects.gallery.hubHint')}
        action={{ label: t('projects.gallery.open'), icon: 'images-outline', variant: 'outline', onPress: () => go('/project/gallery') }}
      />
    </Screen>
  );
}
