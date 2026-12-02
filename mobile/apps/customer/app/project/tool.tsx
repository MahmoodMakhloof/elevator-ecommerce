/**
 * OWNER: agent "customer-projects" — Free BOM tool without an account
 * (docs/BOM_TOOL.md), the app twin of the web /projects/tool:
 * specs (same three steps as project/new) → POST /projects/bom/preview →
 * lines kept on the device (bomOutputs.ts saveGuestBom) → edit quantities /
 * remove lines → outputs. Nothing is saved server-side.
 *
 * Sign-in is asked only where an account is needed: «احفظها مشروعًا»
 * (POST /projects with the same specs; the saved BOM is generated again, so
 * local edits are not carried over) and «حوّلها إلى مناقصة» (stashTenderDraft →
 * /tender/new?fromDraft=). Excel (guest export, share sheet), the cart and the
 * open-market request work for guests (cart checkout / request send ask for
 * sign-in themselves).
 */

import { useEffect, useMemo, useState } from 'react';
import { router, Stack } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Badge,
  Button,
  Card,
  Icon,
  Loading,
  Screen,
  SegmentedTabs,
  Text,
  apiErrorMessage,
  formatMoney,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { useRequireAuth } from '../../src/lib/auth';
import { initialProjectForm, projectStepError, toCreateInput, type ProjectFormState } from '../../src/features/projects/project/projectForm';
import { ProjectStepBasics, ProjectStepReview, ProjectStepSpecs } from '../../src/features/projects/project/ProjectFormSteps';
import { Stepper } from '../../src/features/projects/shared/Stepper';
import { BomOutputsCard } from '../../src/features/projects/project/BomOutputsCard';
import {
  guestKey,
  guestLinesToTenderItems,
  loadGuestBom,
  previewToGuestLines,
  saveGuestBom,
  type GuestBomDraft,
  type OutputLine,
} from '../../src/features/projects/project/bomOutputs';
import { stashTenderDraft } from '../../src/features/projects/project/tenderHandoff';
import { shareStudioFile } from '../../src/features/projects/cabin/studioFiles';

type StepKey = '0' | '1' | '2';

export default function ProjectToolScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const requireAuth = useRequireAuth();
  const [ready, setReady] = useState(false);
  const [draft, setDraftState] = useState<GuestBomDraft | null>(null);
  const [form, setFormState] = useState<ProjectFormState>(initialProjectForm);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState<'generate' | 'export' | 'save' | null>(null);

  useEffect(() => {
    let alive = true;
    loadGuestBom()
      .then((d) => alive && d && Array.isArray(d.lines) && setDraftState(d))
      .catch(() => undefined)
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const setDraft = (next: GuestBomDraft | null) => {
    setDraftState(next);
    void saveGuestBom(next).catch(() => undefined);
  };

  const lines = useMemo(() => draft?.lines ?? [], [draft]);
  // Debounced: quantity steppers must not hit the (throttled, public) estimate on every tap.
  const [estimateInput, setEstimateInput] = useState<Array<{ key: string; itemId: string | null; quantity: number }>>([]);
  useEffect(() => {
    const timer = setTimeout(() => setEstimateInput(lines.map((l, i) => ({ key: guestKey(i), itemId: l.itemId ?? null, quantity: l.quantity }))), 600);
    return () => clearTimeout(timer);
  }, [lines]);
  const est = useApi((_signal) => projectsApi.estimateGuestBom(estimateInput), [estimateInput], { enabled: estimateInput.length > 0 });
  const outputLines: OutputLine[] = useMemo(
    () =>
      lines.map((l, i) => ({
        key: guestKey(i),
        name: l.itemName || l.productRole,
        quantity: l.quantity,
        unitLabel: t(`projects.spec.unit.${l.unit}`),
        specs: l.itemName && l.itemName !== l.productRole ? l.productRole : '',
      })),
    [lines, t],
  );

  const next = () => {
    const err = projectStepError(step, form, t);
    if (err) {
      toast.error(err);
      return;
    }
    setStep((s) => Math.min(2, s + 1));
  };

  const generate = async () => {
    setBusy('generate');
    try {
      const input = toCreateInput(form);
      const { lines: preview } = await projectsApi.previewBom(input);
      if (!preview.length) {
        toast.error(t('projects.bomTool.noLines'));
        return;
      }
      setDraft({ name: input.name, input, lines: previewToGuestLines(preview, locale), updatedAt: new Date().toISOString() });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.bomTool.generateFailed')));
    } finally {
      setBusy(null);
    }
  };

  const setQty = (index: number, quantity: number) =>
    draft && setDraft({ ...draft, lines: draft.lines.map((l, i) => (i === index ? { ...l, quantity } : l)), updatedAt: new Date().toISOString() });
  const removeLine = (index: number) =>
    draft && setDraft({ ...draft, lines: draft.lines.filter((_, i) => i !== index), updatedAt: new Date().toISOString() });

  const exportExcel = async () => {
    if (!draft?.lines.length) return;
    setBusy('export');
    try {
      const file = await projectsApi.exportGuestBom({ name: draft.name, lang: locale, lines: draft.lines });
      const result = await shareStudioFile(file.filename, file.mime, file.base64);
      if (result === 'unavailable') toast.error(t('projects.bomTool.shareUnavailable'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.bomTool.exportFailed')));
    } finally {
      setBusy(null);
    }
  };

  const convertToTender = () => {
    if (!draft?.lines.length || !requireAuth()) return;
    router.push(stashTenderDraft({ title: draft.name, description: '', services: ['SUPPLY'], items: guestLinesToTenderItems(draft.lines), attachments: [] }));
  };

  const saveAsProject = async () => {
    if (!draft || !requireAuth()) return;
    setBusy('save');
    try {
      const project = await projectsApi.createProject(draft.input);
      toast.success(t('projects.form.created'));
      setDraft(null);
      router.replace({ pathname: '/project/[id]', params: { id: project.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.form.createFailed')));
    } finally {
      setBusy(null);
    }
  };

  const header = <Stack.Screen options={{ title: t('projects.bomTool.toolTitle') }} />;
  if (!ready) return <Screen>{header}<Loading /></Screen>;

  if (!draft) {
    const onTab = (key: StepKey) => {
      const target = Number(key);
      if (target < step) setStep(target);
    };
    return (
      <Screen
        scroll
        footer={
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            {step > 0 ? <Button label={t('common.back')} variant="outline" onPress={() => setStep((s) => s - 1)} disabled={!!busy} style={{ flex: 1 }} /> : null}
            {step < 2 ? (
              <Button label={t('common.next')} variant="primary" onPress={next} style={{ flex: 2 }} />
            ) : (
              <Button label={t('projects.bomTool.generate')} variant="electric" icon="list-outline" onPress={() => void generate()} loading={busy === 'generate'} style={{ flex: 2 }} />
            )}
          </View>
        }
      >
        {header}
        <View style={{ gap: theme.spacing.xs }}>
          <Badge label={t('projects.bomTool.free')} tone="success" />
          <Text variant="caption">{t('projects.bomTool.toolIntro')}</Text>
        </View>
        <SegmentedTabs<StepKey>
          options={[
            { key: '0', label: t('projects.form.stepProject') },
            { key: '1', label: t('projects.form.stepSpecs') },
            { key: '2', label: t('projects.form.stepReview') },
          ]}
          value={String(step) as StepKey}
          onChange={onTab}
        />
        {step === 0 ? <ProjectStepBasics form={form} setForm={(u) => setFormState(u)} /> : null}
        {step === 1 ? <ProjectStepSpecs form={form} setForm={(u) => setFormState(u)} /> : null}
        {step === 2 ? <ProjectStepReview form={form} /> : null}
      </Screen>
    );
  }

  const totalFor = (i: number) => est.data?.lines.find((l) => l.key === guestKey(i))?.total ?? null;

  return (
    <Screen scroll>
      {header}
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title" accessibilityRole="header">
          {draft.name}
        </Text>
        <Text variant="caption">{signedIn ? t('projects.bomTool.editableHint') : t('projects.bomTool.localNote')}</Text>
      </View>

      <Card padded={false}>
        {draft.lines.map((line, i) => {
          const name = line.itemName || line.productRole;
          const total = totalFor(i);
          return (
            <View key={i} style={[styles.row, { padding: theme.spacing.md, gap: theme.spacing.sm }, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong" numberOfLines={2}>
                    {name}
                  </Text>
                  {line.itemName && line.itemName !== line.productRole ? <Text variant="caption">{line.productRole}</Text> : null}
                  <Text variant="caption">
                    {total && total > 0
                      ? t('projects.bomTool.lineEstimate', { value: formatMoney(total, est.data?.summary.currency ?? projectsApi.DEFAULT_CURRENCY, 0, locale) })
                      : t('projects.bomTool.lineEstimateNa')}
                  </Text>
                </View>
                <Pressable onPress={() => removeLine(i)} accessibilityRole="button" accessibilityLabel={t('projects.bomTool.removeLine', { name })} hitSlop={12} style={{ padding: 12 }}>
                  <Icon name="trash-outline" size={20} color={theme.colors.textMuted} />
                </Pressable>
              </View>
              <Stepper label={t(`projects.spec.unit.${line.unit}`)} value={line.quantity} min={1} max={100000} onChange={(n) => setQty(i, n)} />
            </View>
          );
        })}
      </Card>

      <BomOutputsCard
        lines={outputLines}
        estimate={est.data ?? null}
        estimateLoading={est.loading}
        name={draft.name}
        onExportExcel={() => void exportExcel()}
        exporting={busy === 'export'}
        onConvertToTender={convertToTender}
        disabled={!!busy}
      />

      <Card>
        <View style={{ gap: theme.spacing.sm }}>
          {!signedIn ? <Text variant="caption">{t('projects.bomTool.signInToSave')}</Text> : null}
          <Text variant="caption">{t('projects.bomTool.saveHint')}</Text>
          <Button label={t('projects.bomTool.saveAsProject')} variant="primary" icon="save-outline" onPress={() => void saveAsProject()} loading={busy === 'save'} disabled={!!busy} fullWidth />
        </View>
      </Card>
      <Button label={t('projects.bomTool.startOver')} variant="ghost" icon="refresh-outline" onPress={() => setDraft(null)} disabled={!!busy} fullWidth />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8 },
});
