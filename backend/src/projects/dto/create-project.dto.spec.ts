import 'reflect-metadata';
import { dtoErrors } from '../../../test/helpers/validate-dto';
import { CreateProjectDto, MAX_PROJECT_ELEVATORS, MAX_SPEC_FEATURES } from './create-project.dto';

const spec = (over: Record<string, unknown> = {}) => ({
  capacityKg: 630,
  speedMps: 1,
  stops: 6,
  doorType: 'AUTOMATIC',
  machineType: 'GEARLESS',
  controlType: 'MICROPROCESSOR',
  ...over,
});
const project = (over: Record<string, unknown> = {}) => ({
  name: 'برج النيل',
  buildingsCount: 1,
  floorsPerBuilding: 6,
  elevatorsCount: 2,
  spec: spec(),
  ...over,
});

describe('CreateProjectDto bounds', () => {
  it('accepts a normal project with and without features', async () => {
    expect(await dtoErrors(CreateProjectDto, project())).toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ spec: spec({ features: ['ARD', 'VVVF'] }) }))).toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ spec: spec({ features: [] }) }))).toEqual([]);
  });

  it(`caps spec.features at ${50} entries`, async () => {
    expect(MAX_SPEC_FEATURES).toBe(50);
    const ok = Array.from({ length: 50 }, (_, i) => `f${i}`);
    expect(await dtoErrors(CreateProjectDto, project({ spec: spec({ features: ok }) }))).toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ spec: spec({ features: [...ok, 'x'] }) }))).not.toEqual([]);
  });

  it('caps each feature label length', async () => {
    expect(await dtoErrors(CreateProjectDto, project({ spec: spec({ features: ['x'.repeat(101)] }) }))).not.toEqual([]);
  });

  it('caps the elevator/building/floor counts that multiply BOM quantities', async () => {
    expect(await dtoErrors(CreateProjectDto, project({ elevatorsCount: MAX_PROJECT_ELEVATORS }))).toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ elevatorsCount: MAX_PROJECT_ELEVATORS + 1 }))).not.toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ buildingsCount: 1_000_000 }))).not.toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ floorsPerBuilding: 1_000_000 }))).not.toEqual([]);
    expect(await dtoErrors(CreateProjectDto, project({ spec: spec({ stops: 1_000_000 }) }))).not.toEqual([]);
  });
});
