/**
 * Choice lists for the project specification enums, labelled from the
 * `projects.spec.*` catalog. One source for the create form and the detail
 * screen, so a stored "SEMI_AUTOMATIC" is never printed raw.
 */
import type { TFunction, projectsApi } from '@montra/core';
import type { Choice } from '../shared/ChoiceChips';


type Opt<K extends string> = Array<Choice<K>>;

const DOOR = ['SEMI_AUTOMATIC', 'AUTOMATIC'] as const;
const MACHINE = ['GEARED', 'GEARLESS'] as const;
const CONTROL = ['PLC', 'MICROPROCESSOR'] as const;
const CABIN = ['STAINLESS', 'WOOD', 'CUSTOM'] as const;
const ORIGIN = ['EGYPT', 'TURKEY', 'CHINA', 'EUROPE', 'ITALY', 'OTHER'] as const;
const UNITS = ['PCS', 'SET', 'M', 'KG'] as const;

const build = <K extends string>(keys: readonly K[], group: string, t: TFunction): Opt<K> =>
  keys.map((key) => ({ key, label: t(`projects.spec.${group}.${key}`) }));

export const doorOptions = (t: TFunction): Opt<projectsApi.DoorType> => build(DOOR, 'door', t);
export const machineOptions = (t: TFunction): Opt<projectsApi.MachineType> => build(MACHINE, 'machine', t);
export const controlOptions = (t: TFunction): Opt<projectsApi.ControlType> => build(CONTROL, 'control', t);
export const cabinOptions = (t: TFunction): Opt<projectsApi.CabinType> => build(CABIN, 'cabin', t);
export const originOptions = (t: TFunction): Opt<projectsApi.OriginPreference> => build(ORIGIN, 'origin', t);
export const unitOptions = (t: TFunction): Opt<projectsApi.BomUnit> => build(UNITS, 'unit', t);

/** Common capacity / speed presets so most users never type a number. */
export const CAPACITY_PRESETS = [320, 450, 630, 800, 1000, 1275, 1600];
export const SPEED_PRESETS = [0.63, 1, 1.6, 2, 2.5];


