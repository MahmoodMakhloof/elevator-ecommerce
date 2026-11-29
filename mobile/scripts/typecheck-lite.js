#!/usr/bin/env node
/**
 * Driver for typecheck-lite.sh: writes a throwaway tsconfig per target that
 * maps @montra/core to its sources and adds the shims, runs tsc, and drops
 * diagnostics that only exist because node_modules are absent.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const target = process.argv[2] || 'all';
const TARGETS = {
  core: ['packages/core/src'],
  customer: ['apps/customer'],
  business: ['apps/business'],
};
const selected = target === 'all' ? Object.keys(TARGETS) : [target];
if (selected.some((t) => !TARGETS[t])) {
  console.error(`Unknown target "${target}". Use core | customer | business | all.`);
  process.exit(2);
}

function findTsc() {
  const candidates = [
    process.env.TSC_PATH,
    path.join(root, 'node_modules', '.bin', 'tsc'),
    '/opt/npm-tools/node_modules/.bin/tsc',
  ].filter(Boolean);
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) {
    console.error('tsc not found. Run `npm install` in mobile/ or set TSC_PATH.');
    process.exit(2);
  }
  return found;
}

/**
 * Noise caused purely by missing packages:
 *  2307 Cannot find module 'x'          7016 Could not find a declaration file
 *  2875 JSX tag requires react/jsx-runtime
 *  7026 JSX element implicitly any (no JSX namespace)
 *  2347 Untyped function calls may not accept type arguments (callee is `any`)
 *  7006 / 7031 Parameter / binding element implicitly any — callbacks passed
 *       to untyped components (e.g. Pressable style={({ pressed }) => …})
 *  2503 / 2694 Cannot find namespace / namespace has no exported member — type
 *       positions like `Notifications.NotificationResponse` on a missing module
 */
const NOISE = new Set([2307, 7016, 2875, 7026, 2347, 7006, 7031, 2503, 2694]);

const tsc = findTsc();
const tmpDir = path.join(root, '.tmp-typecheck');
fs.mkdirSync(tmpDir, { recursive: true });
const shims = fs
  .readdirSync(path.join(__dirname, 'shims'))
  .filter((f) => f.endsWith('.d.ts'))
  .map((f) => path.join(__dirname, 'shims', f));

let totalReal = 0;
for (const name of selected) {
  const include = TARGETS[name].flatMap((dir) => [path.join(root, dir, '**/*.ts'), path.join(root, dir, '**/*.tsx')]);
  const tsconfig = {
    extends: path.join(root, 'tsconfig.base.json'),
    compilerOptions: {
      noEmit: true,
      types: [],
      paths: {
        '@montra/core': [path.join(root, 'packages/core/src/index.ts')],
        '@montra/core/*': [path.join(root, 'packages/core/src/*')],
        react: [path.join(__dirname, 'shims/react.d.ts')],
        'react/jsx-runtime': [path.join(__dirname, 'shims/react-jsx-runtime.d.ts')],
        zustand: [path.join(__dirname, 'shims/zustand.d.ts')],
        'react-native': [path.join(__dirname, 'shims/react-native.d.ts')],
      },
    },
    include: [...include, ...shims],
    // app.config.ts runs in Node under the Expo CLI (needs @types/node, absent here).
    exclude: TARGETS[name].flatMap((dir) => [path.join(root, dir, '**/node_modules/**'), path.join(root, dir, 'app.config.ts')]),
  };
  const file = path.join(tmpDir, `tsconfig.${name}.json`);
  fs.writeFileSync(file, JSON.stringify(tsconfig, null, 2));

  const res = spawnSync(tsc, ['-p', file, '--pretty', 'false'], { encoding: 'utf8' });
  const lines = `${res.stdout}${res.stderr}`.split('\n').filter(Boolean);
  const real = [];
  let noise = 0;
  for (const line of lines) {
    const m = /error TS(\d+):/.exec(line);
    if (!m) {
      // Continuation lines of a multi-line message belong to the previous error.
      if (real.length && /^\s/.test(line)) real.push(line);
      continue;
    }
    if (NOISE.has(Number(m[1]))) {
      noise++;
      if (process.env.SHOW_NOISE) console.log(`  (filtered) ${line.replace(`${root}/`, '')}`);
    } else real.push(line.replace(`${root}/`, ''));
  }
  const count = real.filter((l) => /error TS/.test(l)).length;
  totalReal += count;
  console.log(`\n[${name}] ${count} real error(s), ${noise} missing-module diagnostics filtered`);
  for (const l of real) console.log(`  ${l}`);
}

fs.rmSync(tmpDir, { recursive: true, force: true });
if (totalReal) {
  console.error(`\ntypecheck-lite: ${totalReal} error(s)`);
  process.exit(1);
}
console.log('\ntypecheck-lite: OK');
