// node --test mobile/scripts/ota-native-guard.test.mjs (no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { depsOf, normalizeConfig, nativeChanges } from './ota-native-guard.mjs';

test('package.json: scripts and key order do not count, dependencies do', () => {
  const a = JSON.stringify({ name: 'x', scripts: { a: '1' }, dependencies: { b: '1', a: '1' } });
  const b = JSON.stringify({ dependencies: { a: '1', b: '1' }, scripts: { a: '2' }, name: 'x' });
  const c = JSON.stringify({ dependencies: { a: '1', b: '2' } });
  assert.equal(depsOf(a), depsOf(b));
  assert.notEqual(depsOf(a), depsOf(c));
  assert.equal(depsOf(null), null);
});

test('app config: comments and whitespace ignored, code and URLs are not', () => {
  const base = "// header\n/* block\n comment */\nconst x = 'https://a.com';\nexport default { version: '1.0.0' };\n";
  assert.equal(normalizeConfig(base), normalizeConfig("  // other header\nconst x =   'https://a.com';\n\nexport default { version: '1.0.0' };"));
  assert.notEqual(normalizeConfig(base), normalizeConfig(base.replace('a.com', 'b.com')));
  assert.notEqual(normalizeConfig(base), normalizeConfig(base.replace("'1.0.0'", "'1.0.1'")));
});

function fakeRepo(files) {
  return {
    read: (rev, p) => files[rev][p] ?? null,
    list: (rev, dir) => Object.keys(files[rev]).filter((p) => p.startsWith(`${dir}/`)),
  };
}

test('nativeChanges: JS-only change is safe; plugin, dependency and config changes are not', () => {
  const base = {
    'mobile/package.json': '{"workspaces":["apps/*"]}',
    'mobile/apps/customer/package.json': '{"dependencies":{"expo":"~58.0.0"}}',
    'mobile/packages/core/package.json': '{"peerDependencies":{"expo-font":"*"}}',
    'mobile/apps/customer/app.config.ts': 'export default {}',
    'mobile/apps/customer/plugins/withX.js': 'module.exports = 1',
    'mobile/apps/customer/app/index.tsx': 'old screen',
  };
  const jsOnly = { ...base, 'mobile/apps/customer/app/index.tsx': 'new screen' };
  assert.deepEqual(nativeChanges({ app: 'customer', base: 'b', head: 'h', ...fakeRepo({ b: base, h: jsOnly }) }), []);

  const native = {
    ...base,
    'mobile/apps/customer/package.json': '{"dependencies":{"expo":"~58.0.0","expo-camera":"~58.0.0"}}',
    'mobile/packages/core/package.json': '{"peerDependencies":{"expo-font":"*","expo-camera":"*"}}',
    'mobile/apps/customer/app.config.ts': 'export default { plugins: ["expo-camera"] }',
    'mobile/apps/customer/plugins/withX.js': 'module.exports = 2',
    'mobile/apps/customer/plugins/withY.js': 'new',
  };
  const out = nativeChanges({ app: 'customer', base: 'b', head: 'h', ...fakeRepo({ b: base, h: native }) });
  assert.equal(out.length, 5, out.join('\n'));
  // The other app's files never count for this app.
  const other = { ...base, 'mobile/apps/business/app.config.ts': 'changed' };
  assert.deepEqual(nativeChanges({ app: 'customer', base: 'b', head: 'h', ...fakeRepo({ b: base, h: other }) }), []);
});
