/**
 * Create-project form state and validation. Defaults match the web
 * ProjectForm (1 building, 6 floors, 1 elevator, 1000 kg, 1 m/s, 6 stops,
 * semi-automatic door, geared machine, PLC, stainless cabin).
 */
import { projectsApi, type TFunction } from '@montra/core';

export interface ProjectFormState {
  name: string;
  description: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  patternId?: string;
  spec: {
    capacityKg: number;
    speedMps: number;
    stops: number;
    doorType: projectsApi.DoorType;
    doorOriginPreference?: projectsApi.OriginPreference;
    machineType: projectsApi.MachineType;
    machineOriginPreference?: projectsApi.OriginPreference;
    controlType: projectsApi.ControlType;
    cabinType?: projectsApi.CabinType;
    doorWidthCm?: number;
    floorHeightM?: number;
    pitDepthM?: number;
    overheadM?: number;
    notes: string;
  };
}

export const initialProjectForm: ProjectFormState = {
  name: '',
  description: '',
  buildingsCount: 1,
  floorsPerBuilding: 6,
  elevatorsCount: 1,
  spec: {
    capacityKg: 1000,
    speedMps: 1,
    stops: 6,
    doorType: 'SEMI_AUTOMATIC',
    machineType: 'GEARED',
    controlType: 'PLC',
    cabinType: 'STAINLESS',
    notes: '',
  },
};

/** Step 1 needs a name (2+ chars); numbers are already clamped by the steppers. */
export function projectStepError(step: number, form: ProjectFormState, t: TFunction): string | null {
  if (step === 0 && form.name.trim().length < 2) return t('projects.form.nameRequired');
  if (step === 1 && form.spec.stops > form.floorsPerBuilding + 5) return t('projects.form.stopsTooMany');
  return null;
}

export function toCreateInput(form: ProjectFormState): projectsApi.CreateProjectInput {
  const { notes, ...spec } = form.spec;
  return {
    name: form.name.trim(),
    description: form.description.trim() || undefined,
    buildingsCount: form.buildingsCount,
    floorsPerBuilding: form.floorsPerBuilding,
    elevatorsCount: form.elevatorsCount,
    patternId: form.patternId,
    spec: { ...spec, notes: notes.trim() || undefined },
  };
}
