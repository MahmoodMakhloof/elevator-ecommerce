import { View } from 'react-native';
import { Card, Text, useI18n, useTheme, type projectsApi } from '@montra/core';
import { InfoRow } from '../shared/InfoRow';

/** Project size + the shared elevator specification, with localized enum labels. */
export function SpecSummary({ project }: { project: projectsApi.ProjectDetail }) {
  const { t } = useI18n();
  const theme = useTheme();
  const spec = project.specifications?.[0];
  const rows: Array<[string, string]> = [
    [t('projects.form.buildings'), String(project.buildingsCount)],
    [t('projects.form.floors'), String(project.floorsPerBuilding)],
    [t('projects.form.elevators'), String(project.elevatorsCount)],
  ];
  if (spec) {
    rows.push(
      [t('projects.form.capacity'), t('projects.units.kg', { value: spec.capacityKg })],
      [t('projects.form.speed'), t('projects.units.mps', { value: spec.speedMps })],
      [t('projects.form.stops'), String(spec.stops)],
      [t('projects.form.doorType'), t(`projects.spec.door.${spec.doorType}`)],
      [t('projects.form.machineType'), t(`projects.spec.machine.${spec.machineType}`)],
      [t('projects.form.controlType'), t(`projects.spec.control.${spec.controlType}`)],
    );
    if (spec.cabinType) rows.push([t('projects.form.cabinType'), t(`projects.spec.cabin.${spec.cabinType}`)]);
    if (spec.doorOriginPreference) rows.push([t('projects.form.doorOrigin'), t(`projects.spec.origin.${spec.doorOriginPreference}`)]);
    if (spec.machineOriginPreference) rows.push([t('projects.form.machineOrigin'), t(`projects.spec.origin.${spec.machineOriginPreference}`)]);
    if (spec.doorWidthCm) rows.push([t('projects.form.doorWidth'), t('projects.units.cm', { value: spec.doorWidthCm })]);
    if (spec.floorHeightM) rows.push([t('projects.form.floorHeight'), t('projects.units.m', { value: spec.floorHeightM })]);
    if (spec.pitDepthM) rows.push([t('projects.form.pitDepth'), t('projects.units.m', { value: spec.pitDepthM })]);
    if (spec.overheadM) rows.push([t('projects.form.overhead'), t('projects.units.m', { value: spec.overheadM })]);
  }
  return (
    <Card>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="subheading" accessibilityRole="header">
          {t('projects.detail.specs')}
        </Text>
        {rows.map(([k, v]) => (
          <InfoRow key={k} label={k} value={v} />
        ))}
        {spec?.notes ? <Text variant="caption">{spec.notes}</Text> : null}
      </View>
    </Card>
  );
}
