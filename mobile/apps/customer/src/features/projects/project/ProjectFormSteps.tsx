import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Card, Icon, Input, Text, projectsApi, useApi, useI18n, useTheme } from '@montra/core';
import { ChoiceChips } from '../shared/ChoiceChips';
import { InfoRow } from '../shared/InfoRow';
import { Stepper } from '../shared/Stepper';
import type { ProjectFormState } from './projectForm';
import { CAPACITY_PRESETS, SPEED_PRESETS, cabinOptions, controlOptions, doorOptions, machineOptions, originOptions } from './specOptions';

type SetForm = (updater: (f: ProjectFormState) => ProjectFormState) => void;
const L = projectsApi.PROJECT_LIMITS;

/** Step 1 — the project: name, size, and (when Montra offers several) a BOM template. */
export function ProjectStepBasics({ form, setForm }: { form: ProjectFormState; setForm: SetForm }) {
  const { t } = useI18n();
  const theme = useTheme();
  // Patterns are optional: the backend picks the top-priority one when none is sent,
  // so a failed load simply hides the choice.
  const { data: patterns } = useApi((signal) => projectsApi.activePatterns(signal), []);
  return (
    <View style={{ gap: theme.spacing.lg }}>
      <Input
        label={t('projects.form.name')}
        placeholder={t('projects.form.namePlaceholder')}
        value={form.name}
        onChangeText={(name) => setForm((f) => ({ ...f, name }))}
        maxLength={120}
      />
      <Input
        label={`${t('projects.form.description')} (${t('common.optional')})`}
        value={form.description}
        onChangeText={(description) => setForm((f) => ({ ...f, description }))}
        multiline
        maxLength={1000}
      />
      <Stepper label={t('projects.form.buildings')} value={form.buildingsCount} min={L.buildings.min} max={L.buildings.max} onChange={(n) => setForm((f) => ({ ...f, buildingsCount: n }))} />
      <Stepper label={t('projects.form.floors')} value={form.floorsPerBuilding} min={L.floors.min} max={L.floors.max} onChange={(n) => setForm((f) => ({ ...f, floorsPerBuilding: n }))} />
      <Stepper label={t('projects.form.elevators')} value={form.elevatorsCount} min={L.elevators.min} max={L.elevators.max} onChange={(n) => setForm((f) => ({ ...f, elevatorsCount: n }))} />
      {patterns && patterns.length > 1 ? (
        <ChoiceChips
          label={t('projects.form.pattern')}
          options={patterns.map((p) => ({ key: p.id, label: p.name }))}
          value={form.patternId}
          allowNone
          onChange={(patternId) => setForm((f) => ({ ...f, patternId }))}
        />
      ) : null}
    </View>
  );
}

/** Step 2 — the elevator: presets first, steppers for anything else, shaft sizes folded away. */
export function ProjectStepSpecs({ form, setForm }: { form: ProjectFormState; setForm: SetForm }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [showShaft, setShowShaft] = useState(false);
  const setSpec = (patch: Partial<ProjectFormState['spec']>) => setForm((f) => ({ ...f, spec: { ...f.spec, ...patch } }));
  const s = form.spec;
  return (
    <View style={{ gap: theme.spacing.lg }}>
      <ChoiceChips
        label={t('projects.form.capacity')}
        options={CAPACITY_PRESETS.map((kg) => ({ key: String(kg), label: t('projects.units.kg', { value: kg }) }))}
        value={String(s.capacityKg)}
        onChange={(v) => v && setSpec({ capacityKg: Number(v) })}
      />
      <Stepper label={t('projects.form.capacityCustom')} unit={t('projects.units.kgShort')} value={s.capacityKg} min={L.capacityKg.min} max={L.capacityKg.max} step={25} onChange={(capacityKg) => setSpec({ capacityKg })} />
      <ChoiceChips
        label={t('projects.form.speed')}
        options={SPEED_PRESETS.map((v) => ({ key: String(v), label: t('projects.units.mps', { value: v }) }))}
        value={String(s.speedMps)}
        onChange={(v) => v && setSpec({ speedMps: Number(v) })}
      />
      <Stepper label={t('projects.form.stops')} value={s.stops} min={L.stops.min} max={L.stops.max} onChange={(stops) => setSpec({ stops })} />
      <ChoiceChips label={t('projects.form.doorType')} options={doorOptions(t)} value={s.doorType} onChange={(v) => v && setSpec({ doorType: v })} />
      <ChoiceChips label={t('projects.form.doorOrigin')} options={originOptions(t)} value={s.doorOriginPreference} allowNone onChange={(v) => setSpec({ doorOriginPreference: v })} />
      <ChoiceChips label={t('projects.form.machineType')} options={machineOptions(t)} value={s.machineType} onChange={(v) => v && setSpec({ machineType: v })} />
      <ChoiceChips label={t('projects.form.machineOrigin')} options={originOptions(t)} value={s.machineOriginPreference} allowNone onChange={(v) => setSpec({ machineOriginPreference: v })} />
      <ChoiceChips label={t('projects.form.controlType')} options={controlOptions(t)} value={s.controlType} onChange={(v) => v && setSpec({ controlType: v })} />
      <ChoiceChips label={t('projects.form.cabinType')} options={cabinOptions(t)} value={s.cabinType} allowNone onChange={(v) => setSpec({ cabinType: v })} />

      <Pressable
        onPress={() => setShowShaft((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showShaft }}
        accessibilityLabel={t('projects.form.shaft')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 }}
      >
        <Icon name={showShaft ? 'chevron-up' : 'chevron-down'} size={18} color={theme.colors.electric} />
        <Text variant="label" tone="electric">
          {t('projects.form.shaft')}
        </Text>
      </Pressable>
      {showShaft ? (
        <View style={{ gap: theme.spacing.lg }}>
          <Stepper label={t('projects.form.doorWidth')} unit={t('projects.units.cmShort')} value={s.doorWidthCm ?? 80} min={L.doorWidthCm.min} max={L.doorWidthCm.max} step={5} onChange={(doorWidthCm) => setSpec({ doorWidthCm })} />
          <Stepper label={t('projects.form.floorHeight')} unit={t('projects.units.mShort')} value={s.floorHeightM ?? 3} min={L.floorHeightM.min} max={L.floorHeightM.max} step={0.1} decimals={2} onChange={(floorHeightM) => setSpec({ floorHeightM })} />
          <Stepper label={t('projects.form.pitDepth')} unit={t('projects.units.mShort')} value={s.pitDepthM ?? 1.4} min={L.pitDepthM.min} max={L.pitDepthM.max} step={0.1} decimals={2} onChange={(pitDepthM) => setSpec({ pitDepthM })} />
          <Stepper label={t('projects.form.overhead')} unit={t('projects.units.mShort')} value={s.overheadM ?? 4} min={L.overheadM.min} max={L.overheadM.max} step={0.1} decimals={2} onChange={(overheadM) => setSpec({ overheadM })} />
        </View>
      ) : null}
      <Input
        label={`${t('projects.form.notes')} (${t('common.optional')})`}
        value={s.notes}
        onChangeText={(notes) => setSpec({ notes })}
        multiline
        maxLength={2000}
      />
    </View>
  );
}

/** Step 3 — review before the BOM is generated. */
export function ProjectStepReview({ form }: { form: ProjectFormState }) {
  const { t } = useI18n();
  const theme = useTheme();
  const s = form.spec;
  const rows: Array<[string, string]> = [
    [t('projects.form.name'), form.name.trim()],
    [t('projects.form.buildings'), String(form.buildingsCount)],
    [t('projects.form.floors'), String(form.floorsPerBuilding)],
    [t('projects.form.elevators'), String(form.elevatorsCount)],
    [t('projects.form.capacity'), t('projects.units.kg', { value: s.capacityKg })],
    [t('projects.form.speed'), t('projects.units.mps', { value: s.speedMps })],
    [t('projects.form.stops'), String(s.stops)],
    [t('projects.form.doorType'), t(`projects.spec.door.${s.doorType}`)],
    [t('projects.form.machineType'), t(`projects.spec.machine.${s.machineType}`)],
    [t('projects.form.controlType'), t(`projects.spec.control.${s.controlType}`)],
  ];
  if (s.cabinType) rows.push([t('projects.form.cabinType'), t(`projects.spec.cabin.${s.cabinType}`)]);
  return (
    <View style={{ gap: theme.spacing.md }}>
      <Card>
        <View style={{ gap: theme.spacing.xs }}>
          {rows.map(([k, v]) => (
            <InfoRow key={k} label={k} value={v} />
          ))}
        </View>
      </Card>
      <Text variant="caption">{t('projects.form.reviewHint')}</Text>
    </View>
  );
}
