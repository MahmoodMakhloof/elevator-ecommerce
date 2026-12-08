#!/usr/bin/env node
/**
 * OTA runtime-safety guard (docs/MOBILE_RELEASES.md).
 *
 * Both apps use runtimeVersion { policy: 'appVersion' }: every binary whose
 * `version` is 1.0.0 accepts every update published for runtime 1.0.0, even
 * when its native layer (native modules, config plugins, manifest) is older
 * than the JS in the update. Such an update crashes or misbehaves on launch.
 *
 * This guard compares the native-relevant inputs of one app between BASE (the
 * commit an installed binary was built from) and HEAD, and fails when any of
 * them changed. Then a new APK is needed (and the `version` should be bumped,
 * so older binaries stop receiving updates they cannot run).
 *
 * Native-relevant inputs (conservative: when in doubt it fails):
 *  - dependency maps (dependencies, devDependencies, peerDependencies,
 *    optionalDependencies, overrides, resolutions, workspaces) of
 *    mobile/package.json, mobile/apps/<app>/package.json and every
 *    mobile/packages/<pkg>/package.json. Scripts / descriptions are ignored.
 *  - mobile/apps/<app>/app.config.{ts,js} and app.json: any change except
 *    comments and whitespace (intent filters, permissions, plugins, version...).
 *  - anything under mobile/apps/<app>/plugins/ (config plugins), android/, ios/.
 *
 * Why not @expo/fingerprint: mobile/ has no lockfile, so two installs on
 * different days resolve different patch versions and the fingerprint differs
 * with no change of ours (false alarms), while the build's own install cannot
 * be reproduced. A git diff of the inputs we control is deterministic.
 * Limit: it cannot see version drift inside a dependency range (see docs).
 *
 * Usage: node mobile/scripts/ota-native-guard.mjs --app customer --base <sha> [--head HEAD] [--warn]
 * Exit: 0 safe, 1 native change (or 0 with --warn), 2 usage / base commit unknown.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEP_KEYS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'overrides', 'resolutions', 'workspaces'];
const CONFIG_FILES = ['app.config.ts', 'app.config.js', 'app.json'];
const NATIVE_DIRS = ['plugins', 'android', 'ios'];

/** Stable JSON (sorted keys) so key order never counts as a change. */
export function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

/** The native-relevant part of a package.json text (null when the file is absent). */
export function depsOf(text) {
  if (text == null) return null;
  const pkg = JSON.parse(text);
  const out = {};
  for (const k of DEP_KEYS) if (pkg[k] !== undefined) out[k] = pkg[k];
  return stable(out);
}

/**
 * Config source without block comments, whole-line `//` comments and
 * whitespace. Trailing `//` comments are kept on purpose: stripping them would
 * also cut URLs inside strings (`https://...`), so editing one still counts as
 * a change (conservative).
 */
export function normalizeConfig(text) {
  if (text == null) return null;
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .join('\n')
    .replace(/\s+/g, ' ')
    .trim();
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

function show(rev, path) {
  try {
    return git(['show', `${rev}:${path}`]);
  } catch {
    return null;
  }
}

function lsTree(rev, dir) {
  try {
    return git(['ls-tree', '-r', '--name-only', rev, '--', dir]).split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

/** Returns the list of human-readable native changes between base and head for one app. */
export function nativeChanges({ app, base, head = 'HEAD', read = show, list = lsTree }) {
  const changes = [];
  const pkgFiles = new Set(['mobile/package.json', `mobile/apps/${app}/package.json`]);
  for (const rev of [base, head]) for (const f of list(rev, 'mobile/packages')) if (/^mobile\/packages\/[^/]+\/package\.json$/.test(f)) pkgFiles.add(f);
  for (const f of [...pkgFiles].sort()) {
    const a = depsOf(read(base, f));
    const b = depsOf(read(head, f));
    if (a !== b) changes.push(`${f}: dependencies changed`);
  }
  for (const name of CONFIG_FILES) {
    const f = `mobile/apps/${app}/${name}`;
    if (normalizeConfig(read(base, f)) !== normalizeConfig(read(head, f))) changes.push(`${f}: native app config changed`);
  }
  for (const d of NATIVE_DIRS) {
    const dir = `mobile/apps/${app}/${d}`;
    const files = new Set([...list(base, dir), ...list(head, dir)]);
    for (const f of [...files].sort()) if (read(base, f) !== read(head, f)) changes.push(`${f}: native file changed`);
  }
  return changes;
}

function parseArgs(argv) {
  const o = { head: 'HEAD', warn: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--warn') o.warn = true;
    else if (a === '--app' || a === '--base' || a === '--head') o[a.slice(2)] = argv[++i];
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

function main() {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message));
    return 2;
  }
  if (!/^(customer|business)$/.test(o.app || '') || !o.base) {
    console.error('usage: ota-native-guard.mjs --app customer|business --base <sha> [--head <rev>] [--warn]');
    return 2;
  }
  const gha = !!process.env.GITHUB_ACTIONS;
  try {
    git(['rev-parse', '--verify', '--quiet', `${o.base}^{commit}`]);
  } catch {
    const msg = `Base commit ${o.base} is not in this clone (fetch-depth 0?). Cannot prove the update is safe.`;
    console.error(gha ? `::error title=OTA guard (${o.app})::${msg}` : msg);
    return 2;
  }
  const changes = nativeChanges({ app: o.app, base: o.base, head: o.head });
  if (changes.length === 0) {
    console.log(`OTA guard (${o.app}): no native change between ${o.base.slice(0, 8)} and ${o.head}. Safe to publish.`);
    return 0;
  }
  const head = `Native layer of the ${o.app} app changed since ${o.base.slice(0, 8)} (the installed build).`;
  const tail = o.warn
    ? 'Older binaries on this runtime would break with this update: uninstall them or install the newest APK.'
    : 'An OTA update cannot carry this. Build a new APK (workflow "Mobile · APK (local build)") and bump `version` in app.config.ts so older binaries stop taking updates.';
  const body = `${head}\n${changes.map((c) => `  - ${c}`).join('\n')}\n${tail}`;
  if (gha) console.log(`::${o.warn ? 'warning' : 'error'} title=OTA guard (${o.app})::${body.replace(/\n/g, '%0A')}`);
  else console.error(body);
  return o.warn ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main());
