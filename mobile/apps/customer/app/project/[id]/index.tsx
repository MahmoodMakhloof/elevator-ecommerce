/**
 * OWNER: agent "customer-projects" — Project detail: lifecycle, Montra quotation
 * summary, supply orders after awarding, specs and the BOM.
 * Params: `id` project id
 *
 * Flow (backend/src/projects): the customer edits the BOM, confirms it (Montra
 * then collects supplier offers internally), Montra publishes ONE quotation,
 * the customer awards it on the offers screen. Editing is locked once awarded.
 */

import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';
import {
  Badge,
  Button,
  ErrorState,
  Icon,
  Loading,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { StatusBadge } from '../../../src/features/projects/shared/StatusBadge';
import { projectRef } from '../../../src/features/projects/shared/labels';
import { ProjectLifecycle } from '../../../src/features/projects/project/ProjectLifecycle';
import { QuotationCard } from '../../../src/features/projects/project/QuotationCard';
import { ProjectOrdersList } from '../../../src/features/projects/project/ProjectOrdersList';
import { SpecSummary } from '../../../src/features/projects/project/SpecSummary';
import { BomList } from '../../../src/features/projects/project/BomList';
import { shareProject } from '../../../src/features/projects/project/projectShare';

export default function ProjectIdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState<'confirm' | 'unconfirm' | 'delete' | null>(null);

  const { data, error, loading, refreshing, refresh, reload } = useApi(
    async (signal) => {
      // The quotation failing must not hide the project: it degrades to "preparing".
      const [project, quote] = await Promise.all([
        projectsApi.getProject(id, signal),
        projectsApi.getProjectQuote(id, signal).catch(() => null),
      ]);
      return { project, quote };
    },
    [id],
    { enabled: !!id },
  );

  const title = <Stack.Screen options={{ title: t('projects.screens.project') }} />;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !data) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const { project, quote } = data;
  const awarded = project.status === 'ORDERED' || project.projectOrders.length > 0;
  const confirmed = !!project.bomConfirmedAt;
  const editable = !confirmed && !awarded;

  const act = async (kind: 'confirm' | 'unconfirm', fn: () => Promise<unknown>, okKey: string, failKey: string) => {
    setBusy(kind);
    try {
      await fn();
      toast.success(t(okKey));
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t(failKey)));
    } finally {
      setBusy(null);
    }
  };

  const confirmBom = () =>
    Alert.alert(t('projects.bom.confirmTitle'), t('projects.bom.confirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('projects.bom.confirm'), onPress: () => void act('confirm', () => projectsApi.confirmBom(id), 'projects.bom.confirmed', 'projects.bom.confirmFailed') },
    ]);

  const unconfirmBom = () =>
    Alert.alert(t('projects.bom.unconfirmTitle'), t('projects.bom.unconfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('projects.bom.unconfirm'),
        style: 'destructive',
        onPress: () => void act('unconfirm', () => projectsApi.unconfirmBom(id), 'projects.bom.unconfirmed', 'projects.bom.confirmFailed'),
      },
    ]);

  const remove = () =>
    Alert.alert(t('projects.detail.deleteTitle'), t('projects.detail.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          setBusy('delete');
          try {
            await projectsApi.deleteProject(id);
            toast.success(t('projects.detail.deleted'));
            router.back();
          } catch (err) {
            toast.error(apiErrorMessage(err, t('projects.detail.deleteFailed')));
            setBusy(null);
          }
        },
      },
    ]);

  const openOffers = () => router.push({ pathname: '/project/[id]/offers', params: { id } });

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen
        options={{
          title: t('projects.screens.project'),
          headerRight: () => (
            <Pressable
              onPress={() => void shareProject(project, quote, t, locale)}
              accessibilityRole="button"
              accessibilityLabel={t('projects.detail.share')}
              hitSlop={12}
              style={{ padding: 8 }}
            >
              <Icon name="share-outline" size={22} color={theme.colors.primary} />
            </Pressable>
          ),
        }}
      />

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {project.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
          <Text variant="caption" selectable style={{ writingDirection: 'ltr' }}>
            {projectRef(project.id)}
          </Text>
          <StatusBadge kind="project" status={project.status} />
        </View>
        {project.description ? <Text variant="body">{project.description}</Text> : null}
      </View>

      <ProjectLifecycle project={project} hasQuote={!!quote} />

      {confirmed || awarded ? (
        <QuotationCard quote={quote} compact onOpen={openOffers} />
      ) : null}

      {awarded && project.projectOrders.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionHeader title={project.projectOrders.length > 1 ? t('projects.orders.titleMany') : t('projects.orders.title')} />
          <ProjectOrdersList orders={project.projectOrders} />
        </View>
      ) : null}

      <SpecSummary project={project} />

      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
            {t('projects.detail.bom')}
          </Text>
          <Badge
            label={awarded ? t('projects.bom.locked') : confirmed ? t('projects.bom.confirmedBadge') : t('projects.bom.draftBadge')}
            tone={awarded ? 'danger' : confirmed ? 'success' : 'warning'}
          />
        </View>
        {editable ? <Text variant="caption">{t('projects.bom.draftHint')}</Text> : null}
        {confirmed && !awarded ? <Text variant="caption">{t('projects.bom.confirmedHint')}</Text> : null}
        <BomList projectId={project.id} items={project.bomItems} editable={editable} onChanged={refresh} />
        {editable ? (
          <Button
            label={t('projects.bom.confirm')}
            variant="electric"
            icon="send-outline"
            onPress={confirmBom}
            loading={busy === 'confirm'}
            disabled={!!busy || project.bomItems.length === 0}
            fullWidth
          />
        ) : null}
        {confirmed && !awarded ? (
          <Button label={t('projects.bom.unconfirm')} variant="outline" icon="create-outline" onPress={unconfirmBom} loading={busy === 'unconfirm'} disabled={!!busy} fullWidth />
        ) : null}
      </View>

      {!awarded ? (
        <Button label={t('projects.detail.delete')} variant="ghost" icon="trash-outline" onPress={remove} loading={busy === 'delete'} disabled={!!busy} fullWidth />
      ) : null}
    </Screen>
  );
}
