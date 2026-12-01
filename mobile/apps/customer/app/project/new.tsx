/**
 * OWNER: agent "customer-projects" — Create a project (BOM).
 * Three short steps (project → elevator specs → review) like the web
 * ProjectForm. POST /projects generates the BOM from the active pattern and
 * returns the project, which we open in place of this screen.
 */

import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { View } from 'react-native';
import { Button, Screen, SegmentedTabs, apiErrorMessage, projectsApi, toast, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { initialProjectForm, projectStepError, toCreateInput, type ProjectFormState } from '../../src/features/projects/project/projectForm';
import { ProjectStepBasics, ProjectStepReview, ProjectStepSpecs } from '../../src/features/projects/project/ProjectFormSteps';

type StepKey = '0' | '1' | '2';

export default function ProjectNewScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const [form, setFormState] = useState<ProjectFormState>(initialProjectForm);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const setForm = (updater: (f: ProjectFormState) => ProjectFormState) => setFormState(updater);

  const next = () => {
    const err = projectStepError(step, form, t);
    if (err) {
      toast.error(err);
      return;
    }
    setStep((s) => Math.min(2, s + 1));
  };

  const create = async () => {
    setSubmitting(true);
    try {
      const project = await projectsApi.createProject(toCreateInput(form));
      toast.success(t('projects.form.created'));
      router.replace({ pathname: '/project/[id]', params: { id: project.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.form.createFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  if (!signedIn) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('projects.screens.newProject') }} />
        <SignInPrompt message={t('projects.form.signInHint')} />
        <Button label={t('projects.bomTool.tryWithoutSignIn')} variant="outline" icon="list-outline" onPress={() => router.replace('/project/tool')} fullWidth />
      </Screen>
    );
  }

  // Tabs only go back: jumping forward would skip a step's validation.
  const onTab = (key: StepKey) => {
    const target = Number(key);
    if (target < step) setStep(target);
  };

  return (
    <Screen
      scroll
      footer={
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {step > 0 ? <Button label={t('common.back')} variant="outline" onPress={() => setStep((s) => s - 1)} disabled={submitting} style={{ flex: 1 }} /> : null}
          {step < 2 ? (
            <Button label={t('common.next')} variant="primary" onPress={next} style={{ flex: 2 }} />
          ) : (
            <Button label={t('projects.form.create')} variant="electric" icon="checkmark" onPress={create} loading={submitting} style={{ flex: 2 }} />
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('projects.screens.newProject') }} />
      <SegmentedTabs<StepKey>
        options={[
          { key: '0', label: t('projects.form.stepProject') },
          { key: '1', label: t('projects.form.stepSpecs') },
          { key: '2', label: t('projects.form.stepReview') },
        ]}
        value={String(step) as StepKey}
        onChange={onTab}
      />
      {step === 0 ? <ProjectStepBasics form={form} setForm={setForm} /> : null}
      {step === 1 ? <ProjectStepSpecs form={form} setForm={setForm} /> : null}
      {step === 2 ? <ProjectStepReview form={form} /> : null}
    </Screen>
  );
}
