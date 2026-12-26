// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/services/technician-request.test.mjs
// (no test runner in mobile/; node:test, Node >= 22.6). Mirrors the web offer-request parse rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTechnicianPrefill, prefillDetailParts, technicianRequestHref } from './technicianRequest.ts';

test('href keeps valid values and drops the rest', () => {
  const href = technicianRequestHref({ service: 'installation', urgent: true, floors: 8, kind: 'passenger', buildingType: 'VILLA', capacityKg: 630, doorType: 'AUTOMATIC' });
  assert.deepEqual(href.params, { service: 'installation', urgent: '1', floors: '8', kind: 'PASSENGER', buildingType: 'VILLA', capacityKg: '630', doorType: 'AUTOMATIC' });
  const bad = technicianRequestHref({ service: 'Bad Slug', floors: 0, kind: 'ROCKET', capacityKg: 50, buildingType: 'CASTLE' });
  assert.deepEqual(bad.params, {});
});

test('parse round-trips the href', () => {
  const { params } = technicianRequestHref({ service: 'maintenance', floors: 12, buildingType: 'COMMERCIAL', capacityKg: 1000, doorType: 'SEMI_AUTOMATIC', urgent: true });
  assert.deepEqual(parseTechnicianPrefill(params), {
    service: 'maintenance',
    urgent: true,
    floors: 12,
    kind: 'PASSENGER',
    buildingType: 'COMMERCIAL',
    capacityKg: 1000,
    doorType: 'SEMI_AUTOMATIC',
  });
});

test('building picks the kind when none is given', () => {
  assert.equal(parseTechnicianPrefill({ buildingType: 'hospital' }).kind, 'HOSPITAL');
  assert.equal(parseTechnicianPrefill({ buildingType: 'VILLA' }).kind, 'HOME');
  assert.equal(parseTechnicianPrefill({ buildingType: 'VILLA', kind: 'FREIGHT' }).kind, 'FREIGHT');
});

test('out-of-range values and door codes', () => {
  assert.deepEqual(parseTechnicianPrefill({ floors: '500', capacityKg: 'x', urgent: 'no' }), {});
  assert.equal(parseTechnicianPrefill({ doorType: 'semi_automatic' }).doorType, 'SEMI_AUTOMATIC');
  assert.equal(parseTechnicianPrefill({ doorType: 'SLIDING' }).doorType, undefined);
});

test('detail parts for the description', () => {
  assert.deepEqual(prefillDetailParts({ buildingType: 'MEDICAL', capacityKg: 630, doorType: 'AUTOMATIC' }), [
    { key: 'services.request.prefill.building.HOSPITAL' },
    { key: 'services.request.prefill.capacity', params: { kg: 630 } },
    { key: 'services.request.prefill.door.AUTOMATIC' },
  ]);
  assert.deepEqual(prefillDetailParts({}), []);
  assert.deepEqual(prefillDetailParts({ machineType: 'GEARLESS', tier: 'PREMIUM' }).map((x) => x.key), ['services.request.prefill.machine.GEARLESS', 'services.request.prefill.tier.PREMIUM']);
});

test('the calculator hands over its machine and package too', () => {
  const { params } = technicianRequestHref({ service: 'installation', floors: 6, machineType: 'GEARED', tier: 'STANDARD' });
  assert.deepEqual(params, { service: 'installation', floors: '6', machineType: 'GEARED', tier: 'STANDARD' });
  assert.deepEqual(parseTechnicianPrefill(params), { service: 'installation', floors: 6, machineType: 'GEARED', tier: 'STANDARD' });
  assert.deepEqual(parseTechnicianPrefill({ tier: 'GOLD', machineType: '1' }), {});
});
