#!/usr/bin/env node
/**
 * Prints, as KEY=VALUE lines for $GITHUB_ENV, what an EAS build profile gives
 * its build, so an OTA update for that profile's channel is bundled with the
 * same values (docs/MOBILE_RELEASES.md):
 *  - every `env` entry of the profile (following `extends`), e.g. EXPO_PUBLIC_API_URL;
 *  - EAS_UPDATE_CHANNEL: the profile's `channel`;
 *  - EAS_ENVIRONMENT: the profile's `environment`, else what EAS picks for the
 *    build (developmentClient → development, internal distribution → preview,
 *    otherwise production). `eas update` needs it on SDK 55+.
 *
 * Usage: node mobile/scripts/eas-profile-env.mjs <path/to/eas.json> <profile>
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function resolveProfile(eas, name, seen = new Set()) {
  const p = eas?.build?.[name];
  if (!p) throw new Error(`eas.json has no build profile "${name}"`);
  if (seen.has(name)) throw new Error(`eas.json: "extends" cycle at "${name}"`);
  seen.add(name);
  const parent = p.extends ? resolveProfile(eas, p.extends, seen) : {};
  return { ...parent, ...p, env: { ...(parent.env || {}), ...(p.env || {}) } };
}

export function profileEnv(eas, name) {
  const p = resolveProfile(eas, name);
  const environment = p.environment || (p.developmentClient ? 'development' : p.distribution === 'internal' ? 'preview' : 'production');
  const out = { ...p.env, EAS_UPDATE_CHANNEL: p.channel || '', EAS_ENVIRONMENT: environment };
  for (const [k, v] of Object.entries(out)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || /[\r\n]/.test(String(v))) throw new Error(`eas.json env ${k}: unsupported name or multi-line value`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [file, name] = process.argv.slice(2);
  if (!file || !name) {
    console.error('usage: eas-profile-env.mjs <eas.json> <profile>');
    process.exit(2);
  }
  try {
    const env = profileEnv(JSON.parse(fs.readFileSync(file, 'utf8')), name);
    for (const [k, v] of Object.entries(env)) console.log(`${k}=${v}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
