// node --test mobile/scripts/eas-profile-env.test.mjs (no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { profileEnv } from './eas-profile-env.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

test('preview-prod of both apps: production API, channel preview-prod, EAS env preview', () => {
  for (const app of ['customer', 'business']) {
    const eas = JSON.parse(fs.readFileSync(path.join(here, '..', 'apps', app, 'eas.json'), 'utf8'));
    const env = profileEnv(eas, 'preview-prod');
    assert.equal(env.EXPO_PUBLIC_API_URL, 'https://api.montralift.com/api/v1', app);
    assert.equal(env.EAS_UPDATE_CHANNEL, 'preview-prod', app);
    assert.equal(env.EAS_ENVIRONMENT, 'preview', app);
    assert.equal(eas.build['preview-prod'].android.buildType, 'apk', app);
  }
});

test('extends, explicit environment, store builds', () => {
  const eas = {
    build: {
      base: { channel: 'production', env: { A: '1', B: '1' } },
      child: { extends: 'base', env: { B: '2' }, environment: 'staging' },
      store: { channel: 'production' },
    },
  };
  assert.deepEqual(profileEnv(eas, 'child'), { A: '1', B: '2', EAS_UPDATE_CHANNEL: 'production', EAS_ENVIRONMENT: 'staging' });
  assert.equal(profileEnv(eas, 'store').EAS_ENVIRONMENT, 'production');
  assert.throws(() => profileEnv(eas, 'missing'), /no build profile/);
  assert.throws(() => profileEnv({ build: { x: { env: { A: 'a\nb' } } } }, 'x'), /multi-line/);
});
