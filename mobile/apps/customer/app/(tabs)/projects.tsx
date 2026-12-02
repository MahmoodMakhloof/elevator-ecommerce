/**
 * OWNER: agent "customer-projects" — Projects tab: a hub for everything beyond a
 * single spare part: elevator projects (BOM → Montra quotation → awarding),
 * quote requests, Cabin Studio + cabin orders, installation / maintenance
 * services, and the assistant.
 *
 * Guests see every entry point (the studio, the assistant and quote requests
 * work without an account); previews of "my" items appear once signed in.
 */

import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { ErrorState, Loading, Screen, Text, formatDate, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { hrefToPath, useRequireAuth } from '../../src/lib/auth';
import { HubSection } from '../../src/features/projects/hub/HubSection';
import { HubPreviewRow } from '../../src/features/projects/hub/HubPreviewRow';
import { useHubData } from '../../src/features/projects/hub/useHubData';
import { projectRef } from '../../src/features/projects/shared/labels';

const PREVIEW = 3;
const go = (href: unknown) => router.push(href as Href);

export default function TabsProjectsScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const requireAuth = useRequireAuth();
  const { data, error, loading, refreshing, refresh, reload } = useHubData(signedIn);

  /** Account-only destinations open sign-in first, then continue to the destination. */
  const authed = (href: unknown) => () => {
    if (requireAuth(hrefToPath(href))) go(href);
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={signedIn ? refresh : undefined}>
      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header">
          {t('projects.hub.title')}
        </Text>
        <Text variant="caption">{t('projects.hub.intro')}</Text>
      </View>

      {signedIn && loading ? <Loading inline /> : null}
      {signedIn && error ? <ErrorState error={error} onRetry={reload} /> : null}
      {signedIn && data?.failed ? (
        <Text variant="caption" tone="warning">
          {t('projects.hub.partialError')}
        </Text>
      ) : null}

      <HubSection
        icon="business-outline"
        title={t('projects.hub.projects')}
        subtitle={t('projects.hub.projectsHint')}
        // Guests run the free BOM tool locally (project/tool); signed-in users save a project.
        action={{ label: t('projects.hub.newProject'), onPress: signedIn ? authed('/project/new') : () => go('/project/tool') }}
        seeAll={data?.projects?.length ? { label: t('common.seeAll'), onPress: () => go('/project/list') } : undefined}
      >
        {data?.projects?.slice(0, PREVIEW).map((p) => (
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

      {/* Manual quote requests are retired (docs/STORE.md): only earlier ones stay readable. */}
      {data?.quotes?.length ? (
        <HubSection
          icon="document-text-outline"
          title={t('projects.hub.quotes')}
          subtitle={t('projects.hub.quotesHint')}
          action={{ label: t('projects.hub.quotesHistory'), icon: 'time-outline', onPress: () => go('/project/quotes') }}
        >
          {data?.quotes?.slice(0, PREVIEW).map((q) => (
            <HubPreviewRow
              key={q.id}
              title={q.reference}
              subtitle={t('projects.quotes.lines', { count: q.lineCount })}
              kind="quote"
              status={q.status}
              onPress={() => go({ pathname: '/project/quotes/[id]', params: { id: q.id } })}
            />
          ))}
        </HubSection>
      ) : null}

      <HubSection
        icon="cube-outline"
        title={t('projects.hub.cabin')}
        subtitle={t('projects.hub.cabinHint')}
        action={{ label: t('projects.hub.openStudio'), icon: 'color-palette-outline', variant: 'electric', onPress: () => go('/project/studio') }}
        secondary={{ label: t('projects.hub.cabinOrders'), icon: 'receipt-outline', onPress: authed('/project/cabin-orders') }}
      >
        {data?.cabinOrders?.slice(0, PREVIEW).map((o) => (
          <HubPreviewRow
            key={o.id}
            title={o.orderNumber}
            subtitle={formatDate(o.createdAt, locale)}
            kind="order"
            status={o.status}
            onPress={() => go({ pathname: '/project/cabin-orders/[id]', params: { id: o.id } })}
          />
        ))}
      </HubSection>

      <HubSection
        icon="construct-outline"
        title={t('projects.hub.services')}
        subtitle={t('projects.hub.servicesHint')}
        action={{ label: t('projects.hub.requestInstall'), onPress: authed({ pathname: '/project/services/new', params: { type: 'NEW_INSTALLATION' } }) }}
        secondary={{
          label: t('projects.hub.requestMaintenance'),
          icon: 'build-outline',
          onPress: authed({ pathname: '/project/services/new', params: { type: 'MAINTENANCE_CONTRACT' } }),
        }}
        seeAll={data?.services?.length || data?.contracts?.length ? { label: t('common.seeAll'), onPress: () => go('/project/services') } : undefined}
      >
        {data?.contracts?.slice(0, PREVIEW).map((m) => (
          <HubPreviewRow
            key={m.id}
            title={t('projects.maintenance.contractTitle', { ref: m.referenceCode })}
            subtitle={`${formatDate(m.startDate, locale)} – ${formatDate(m.endDate, locale)}`}
            kind="maintenance"
            status={m.status}
            onPress={() => go({ pathname: '/project/maintenance/[id]', params: { id: m.id } })}
          />
        ))}
        {data?.services?.slice(0, PREVIEW).map((s) => (
          <HubPreviewRow
            key={s.id}
            title={t(`projects.services.type.${s.type}`)}
            subtitle={s.referenceCode}
            kind="service"
            status={s.status}
            onPress={() => go({ pathname: '/project/services/[id]', params: { id: s.id } })}
          />
        ))}
      </HubSection>

      {/* PROVIDERS: «اطلب فني» and the directory of verified technicians/companies */}
      <HubSection
        icon="people-outline"
        title={t('services.hub.title')}
        subtitle={t('services.hub.hint')}
        action={{ label: t('services.hub.request'), onPress: authed('/technicians/request') }}
        secondary={{ label: t('services.hub.browse'), icon: 'search-outline', onPress: () => go('/technicians') }}
        seeAll={signedIn ? { label: t('services.hub.mine'), onPress: () => go('/technicians/jobs') } : undefined}
      />

      {/* TENDERS: مناقصات — tender/index (mine), tender/new */}
      <HubSection
        icon="hammer-outline"
        title={t('tenders.hub.title')}
        subtitle={t('tenders.hub.hint')}
        action={{ label: t('tenders.hub.new'), onPress: authed('/tender/new') }}
        seeAll={signedIn ? { label: t('tenders.hub.mine'), onPress: () => go('/tender') } : undefined}
      />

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

      <HubSection
        icon="chatbubbles-outline"
        title={t('projects.hub.assistant')}
        subtitle={t('projects.hub.assistantHint')}
        action={{ label: t('projects.hub.askAssistant'), icon: 'sparkles-outline', variant: 'outline', onPress: () => go('/project/assistant') }}
      />

      {!signedIn ? (
        <View style={{ paddingVertical: theme.spacing.lg }}>
          <SignInPrompt message={t('projects.hub.guestHint')} />
        </View>
      ) : null}
    </Screen>
  );
}
