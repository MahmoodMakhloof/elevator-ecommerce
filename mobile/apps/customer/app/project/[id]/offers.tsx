/**
 * OWNER: agent "customer-projects" — Earlier Montra quotation (history only).
 * Params: `id` project id
 *
 * Montra-managed awarding (ترسية by Montra) is retired (docs/BOM_TOOL.md,
 * backend/src/projects/managed-awarding.ts): accept/reject answer 410. This
 * route stays so old links and notifications still open something useful: it
 * shows the earlier quotation read-only (no accept/reject) plus the supply
 * orders it produced, and points back to the project (BOM tool).
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import {
  Button,
  Card,
  ErrorState,
  Loading,
  Screen,
  SectionHeader,
  Text,
  projectsApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { QuotationCard } from '../../../src/features/projects/project/QuotationCard';
import { ProjectOrdersList } from '../../../src/features/projects/project/ProjectOrdersList';

export default function ProjectIdOffersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const theme = useTheme();

  const { data, error, loading, refreshing, refresh, reload } = useApi(
    async (signal) => {
      const [project, quote] = await Promise.all([
        projectsApi.getProject(id, signal),
        projectsApi.getProjectQuote(id, signal).catch(() => null),
      ]);
      return { project, quote };
    },
    [id],
    { enabled: !!id },
  );

  const title = <Stack.Screen options={{ title: t('projects.bomTool.quoteHistory') }} />;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !data) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const { project, quote } = data;
  const openProject = () => router.replace({ pathname: '/project/[id]', params: { id } });

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <Card>
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="subheading">{t('projects.bomTool.retiredTitle')}</Text>
          <Text variant="caption">{t('projects.bomTool.retiredBody')}</Text>
        </View>
      </Card>

      {quote ? <QuotationCard quote={quote} /> : null}

      {project.projectOrders.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionHeader title={t('projects.bomTool.historyTitle')} />
          <ProjectOrdersList orders={project.projectOrders} />
        </View>
      ) : null}

      <Button label={t('projects.bomTool.backToProject')} variant="outline" icon="arrow-back-outline" onPress={openProject} fullWidth />
    </Screen>
  );
}
