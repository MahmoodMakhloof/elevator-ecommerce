#!/usr/bin/env node
/**
 * Upload plumbing check (packages/core/src/api/multipart.ts), run in Node with
 * fake FormData / XMLHttpRequest doubles:
 *   - file parts keep React Native's { uri, name, type } shape, with a scheme,
 *     a registered MIME type and a file extension;
 *   - text fields go before the file, under the field name "file";
 *   - the XHR transport never sets Content-Type (the boundary is the platform's),
 *     sends no cookies, sends the Bearer header, and maps timeout / network / abort;
 *   - and, as a guard against regressions: nothing in core sends FormData with fetch.
 *
 *   node scripts/check-uploads.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function loadTypescript() {
  for (const p of [path.join(ROOT, 'node_modules', 'typescript'), '/opt/npm-tools/node_modules/typescript']) {
    try {
      return require(p);
    } catch {
      /* next */
    }
  }
  return null;
}

const ts = loadTypescript();
if (!ts) {
  console.log('check-uploads: typescript not installed, skipped');
  process.exit(0);
}

const src = fs.readFileSync(path.join(ROOT, 'packages/core/src/api/multipart.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, require);
const { normalizeUploadFile, normalizeMime, buildUploadForm, sendXhr, TransportError } = mod.exports;

let failed = 0;
let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
  } catch (e) {
    failed++;
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}
function eq(a, b, msg = '') {
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${msg} expected ${sb} got ${sa}`);
}

class FakeForm {
  constructor() {
    this.parts = [];
  }
  append(name, value) {
    this.parts.push([name, value]);
  }
}

class FakeXhr {
  static last = null;
  constructor() {
    this.headers = {};
    this.upload = { onprogress: null };
    this.status = 0;
    this.responseText = '';
    this.timeout = 0;
    this.withCredentials = true; // React Native's default
    this.responseType = '';
    FakeXhr.last = this;
  }
  open(method, url) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(k, v) {
    this.headers[k] = v;
  }
  getResponseHeader(name) {
    return name.toLowerCase() === 'content-type' ? 'application/json' : null;
  }
  send(body) {
    this.body = body;
    queueMicrotask(() => FakeXhr.behaviour(this));
  }
  abort() {
    this.onabort?.();
  }
}

await test('image from the compressor keeps its shape', () => {
  eq(normalizeUploadFile({ uri: 'file:///cache/ImageManipulator/a.webp', name: 'photo-1.webp', type: 'image/webp' }), {
    uri: 'file:///cache/ImageManipulator/a.webp',
    name: 'photo-1.webp',
    type: 'image/webp',
  });
});
await test('bare Android path gets file://', () => {
  eq(normalizeUploadFile({ uri: '/data/user/0/com.montralift.app/cache/rec.m4a', name: 'voice.m4a', type: 'audio/mp4' }).uri, 'file:///data/user/0/com.montralift.app/cache/rec.m4a');
});
await test('content:// URIs are left alone', () => {
  eq(normalizeUploadFile({ uri: 'content://media/external/1', name: 'a.pdf', type: 'application/pdf' }).uri, 'content://media/external/1');
});
await test('aliases become registered types', () => {
  eq(normalizeMime('image/jpg'), 'image/jpeg');
  eq(normalizeMime('audio/x-m4a'), 'audio/mp4');
  eq(normalizeMime('audio/m4a'), 'audio/mp4');
  eq(normalizeMime('IMAGE/PNG; charset=binary'), 'image/png');
});
await test('missing / octet-stream type is guessed from the name', () => {
  eq(normalizeUploadFile({ uri: 'file:///x', name: 'BOM.xlsx', type: '' }).type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  eq(normalizeUploadFile({ uri: 'file:///x', name: 'scan.pdf', type: 'application/octet-stream' }).type, 'application/pdf');
  eq(normalizeUploadFile({ uri: 'file:///x', name: 'noext', type: '' }).type, 'application/octet-stream');
});
await test('a name without extension gets one from the type; paths are stripped', () => {
  eq(normalizeUploadFile({ uri: 'file:///x', name: 'document', type: 'application/pdf' }).name, 'document.pdf');
  eq(normalizeUploadFile({ uri: 'file:///x', name: '', type: 'image/jpeg' }).name, 'file.jpg');
  eq(normalizeUploadFile({ uri: 'file:///x', name: 'a/b/c.png', type: 'image/png' }).name, 'c.png');
});
await test('form: fields first, then the file under "file"', () => {
  const form = buildUploadForm(new FakeForm(), { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpg' }, { kind: 'x' });
  eq(form.parts.map(([k]) => k), ['kind', 'file']);
  eq(form.parts[1][1], { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' });
});
await test('xhr: no Content-Type, no cookies, bearer + text answer', async () => {
  FakeXhr.behaviour = (x) => {
    x.upload.onprogress?.({ loaded: 50, total: 100 });
    x.status = 201;
    x.responseText = '{"url":"https://api.montralift.com/uploads/1-ab.webp"}';
    x.onload();
  };
  const progress = [];
  const res = await sendXhr(
    {
      method: 'POST',
      url: 'https://api.montralift.com/api/v1/upload/image',
      headers: { Authorization: 'Bearer t', 'Content-Type': 'multipart/form-data', Accept: 'application/json' },
      body: new FakeForm(),
      timeoutMs: 120000,
      onProgress: (f) => progress.push(f),
    },
    () => new FakeXhr(),
  );
  const x = FakeXhr.last;
  eq(x.url, 'https://api.montralift.com/api/v1/upload/image', 'no doubled /api/v1:');
  eq(Object.keys(x.headers).sort(), ['Accept', 'Authorization']);
  eq(x.withCredentials, false);
  eq(x.timeout, 120000);
  eq(progress, [0.5]);
  eq(res.status, 201);
  eq(JSON.parse(res.text).url.endsWith('.webp'), true);
  eq(res.header('content-type'), 'application/json');
});
for (const [name, act, kind] of [
  ['timeout', (x) => x.ontimeout(), 'timeout'],
  ['network', (x) => x.onerror(), 'network'],
]) {
  await test(`xhr: ${name} → TransportError(${kind})`, async () => {
    FakeXhr.behaviour = act;
    try {
      await sendXhr({ method: 'POST', url: 'u', headers: {}, body: null, timeoutMs: 1 }, () => new FakeXhr());
      throw new Error('resolved');
    } catch (e) {
      eq(e instanceof TransportError && e.kind, kind);
    }
  });
}
await test('xhr: caller abort → aborted', async () => {
  FakeXhr.behaviour = () => undefined; // never answers
  const ctrl = new AbortController();
  const p = sendXhr({ method: 'POST', url: 'u', headers: {}, body: null, timeoutMs: 1000, signal: ctrl.signal }, () => new FakeXhr());
  ctrl.abort();
  try {
    await p;
    throw new Error('resolved');
  } catch (e) {
    eq(e.kind, 'aborted');
  }
});

// Regression guard: FormData must never reach fetch (expo/fetch cannot send { uri } parts).
await test('core sends FormData only through request()/upload()', () => {
  const http = fs.readFileSync(path.join(ROOT, 'packages/core/src/api/http.ts'), 'utf8');
  if (!/if \(isForm\) \{[\s\S]*?sendXhr\(/.test(http)) throw new Error('http.ts: FormData bodies must go through sendXhr');
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'node_modules') walk(p);
      } else if (/\.tsx?$/.test(e.name)) {
        const s = fs.readFileSync(p, 'utf8');
        if (/fetch\([^)]*\{[^}]*body:\s*form/i.test(s)) offenders.push(path.relative(ROOT, p));
      }
    }
  };
  for (const d of ['packages/core/src', 'apps/customer', 'apps/business']) walk(path.join(ROOT, d));
  if (offenders.length) throw new Error(`fetch() with a FormData body: ${offenders.join(', ')}`);
});

// Voice: the image-picker plugin must not block RECORD_AUDIO (microphonePermission: false does).
await test('app configs keep RECORD_AUDIO', () => {
  for (const app of ['customer', 'business']) {
    const cfg = fs.readFileSync(path.join(ROOT, `apps/${app}/app.config.ts`), 'utf8');
    if (/microphonePermission:\s*false/.test(cfg)) throw new Error(`${app}: microphonePermission: false blocks RECORD_AUDIO`);
    if (/['"]android\.permission\.RECORD_AUDIO['"]\s*,?\s*$/m.test(cfg.split('BLOCKED_ANDROID_PERMISSIONS = [')[1]?.split(']')[0] ?? ''))
      throw new Error(`${app}: RECORD_AUDIO is in the block list`);
    if (!cfg.includes("'android.permission.RECORD_AUDIO'")) throw new Error(`${app}: RECORD_AUDIO not declared`);
  }
});

console.log(failed ? `check-uploads: ${failed} failed, ${passed} passed` : `check-uploads: OK (${passed} checks)`);
process.exit(failed ? 1 : 0);
