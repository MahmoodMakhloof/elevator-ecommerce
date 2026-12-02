/**
 * Plain-text project sheet for the system share sheet — the mobile stand-in
 * for the web's printable project page (the backend has no customer PDF).
 * Includes a link to the same project on the website for a printable view.
 */
import { Share } from 'react-native';
import { config, localizedName, type projectsApi, type Locale, type TFunction } from '@montra/core';
import { projectRef } from '../shared/labels';

export async function shareProject(
  project: projectsApi.ProjectDetail,
  t: TFunction,
  locale: Locale,
): Promise<void> {
  const spec = project.specifications?.[0];
  const lines: string[] = [
    `${project.name} (${projectRef(project.id)})`,
    `${t('projects.status.label')}: ${t(`projects.status.project.${project.status}`)}`,
    `${t('projects.form.buildings')}: ${project.buildingsCount} · ${t('projects.form.floors')}: ${project.floorsPerBuilding} · ${t('projects.form.elevators')}: ${project.elevatorsCount}`,
  ];
  if (spec) {
    lines.push(
      `${t('projects.form.capacity')}: ${t('projects.units.kg', { value: spec.capacityKg })} · ${t('projects.form.speed')}: ${t('projects.units.mps', { value: spec.speedMps })} · ${t('projects.form.stops')}: ${spec.stops}`,
    );
  }
  if (project.bomItems.length) {
    lines.push('', `${t('projects.detail.bom')}:`);
    for (const b of project.bomItems) {
      const name = b.item ? localizedName(b.item, locale) : b.productRole;
      lines.push(`• ${name} — ${b.quantity} ${t(`projects.spec.unit.${b.unit}`)}`);
    }
  }
  const url = `${config.webUrl}/projects/${project.id}`;
  lines.push('', url);
  await Share.share({ message: lines.join('\n'), title: project.name });
}
