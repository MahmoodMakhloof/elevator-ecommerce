/**
 * OWNER: agent "customer-projects" — Project detail = the free BOM tool
 * (docs/BOM_TOOL.md): specs, the editable BOM, Excel export (share sheet) and
 * «حوّلها لمناقصة». Params: `id` project id
 *
 * Montra-managed awarding is removed and its quotations / supply orders are
 * archived (docs/ARCHIVE.md). A project awarded back then (status ORDERED)
 * keeps its BOM locked.
 *
 * Convert to tender opens the tenders module's form with
 * `/tender/new?fromProject=<id>`; that screen calls
 * projectsApi.tenderPrefill(id) (POST /projects/:id/tender-prefill).
 */

import { useMemo, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';
import {
  Badge,
  Button,
  ErrorState,
  Icon,
  Loading,
  Screen,
  Text,
  apiErrorMessage,
  localizedName,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useTheme,
  useSession,
} from '@montra/core';
import { StatusBadge } from '../../../src/features/projects/shared/StatusBadge';
import { projectRef } from '../../../src/features/projects/shared/labels';
import { shareStudioFile } from '../../../src/features/projects/cabin/studioFiles';
import { tenderFromProjectHref } from '../../../src/features/projects/project/tenderHandoff';
import { SpecSummary } from '../../../src/features/projects/project/SpecSummary';
import { BomList } from '../../../src/features/projects/project/BomList';
import { shareProject } from '../../../src/features/projects/project/projectShare';
import { BomOutputsCard } from '../../../src/features/projects/project/BomOutputsCard';
import type { OutputLine } from '../../../src/features/projects/project/bomOutputs';
import { GuestGate } from '../../../src/components/GuestGate';

export default function ProjectIdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);

  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi(
    async (signal) => ({ project: await projectsApi.getProject(id, signal) }),
    [id],
    { enabled: signedIn && !!id },
  );

  // «تقديري» per line + total; re-read whenever the project (its BOM) changes.
  const bomItems = data?.project.bomItems;
  const est = useApi((signal) => projectsApi.projectBomEstimate(id, signal), [id, bomItems], { enabled: !!id && !!bomItems?.length });
  const estimates = useMemo(
    () => (est.data ? Object.fromEntries(est.data.lines.map((l) => [l.key, l.total])) : null),
    [est.data],
  );
  const outputLines: OutputLine[] = useMemo(
    () =>
      (bomItems ?? []).map((b) => {
        const itemName = b.item ? localizedName(b.item, locale) : '';
        return {
          key: b.id,
          name: itemName || b.productRole,
          quantity: b.quantity,
          unitLabel: t(`projects.spec.unit.${b.unit}`),
          specs: itemName && itemName !== b.productRole ? b.productRole : '',
        };
      }),
    [bomItems, locale, t],
  );

  const title = <Stack.Screen options={{ title: t('projects.screens.project') }} />;
  if (!signedIn) return <Screen>{title}<GuestGate /></Screen>;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !data) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const { project } = data;
  // Awarded through the removed Montra-managed flow: read-only (docs/ARCHIVE.md).
  const awarded = project.status === 'ORDERED';
  const editable = !awarded;
  const hasLines = project.bomItems.length > 0;

  const exportExcel = async () => {
    setBusy('export');
    try {
      const file = await projectsApi.exportBom(id, locale);
      const result = await shareStudioFile(file.filename, file.mime, file.base64);
      if (result === 'unavailable') toast.error(t('projects.bomTool.shareUnavailable'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.bomTool.exportFailed')));
    } finally {
      setBusy(null);
    }
  };

  const convertToTender = () => router.push(tenderFromProjectHref(id));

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

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen
        options={{
          title: t('projects.screens.project'),
          headerRight: () => (
            <Pressable
              onPress={() => void shareProject(project, t, locale)}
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

      <SpecSummary project={project} />

      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
            {t('projects.detail.bom')}
          </Text>
          {awarded ? <Badge label={t('projects.bom.locked')} tone="danger" /> : null}
        </View>
        {editable ? <Text variant="caption">{t('projects.bomTool.editableHint')}</Text> : null}
        <BomList projectId={project.id} items={project.bomItems} editable={editable} onChanged={refresh} estimates={editable ? estimates : null} />
      </View>

      {editable && !hasLines ? <Text variant="caption">{t('projects.bomTool.emptyBom')}</Text> : null}
      {editable && hasLines ? (
        <BomOutputsCard
          lines={outputLines}
          estimate={est.data ?? null}
          estimateLoading={est.loading}
          name={project.name}
          onExportExcel={() => void exportExcel()}
          exporting={busy === 'export'}
          onConvertToTender={convertToTender}
          disabled={!!busy}
        />
      ) : null}
      {hasLines && !editable ? (
        <Button
          label={t('projects.bomTool.exportExcel')}
          variant="outline"
          icon="document-outline"
          onPress={() => void exportExcel()}
          loading={busy === 'export'}
          disabled={!!busy}
          fullWidth
        />
      ) : null}

      {!awarded ? (
        <Button label={t('projects.detail.delete')} variant="ghost" icon="trash-outline" onPress={remove} loading={busy === 'delete'} disabled={!!busy} fullWidth />
      ) : null}
    </Screen>
  );
}
