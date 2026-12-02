#!/usr/bin/env node
/**
 * Syntax check for every .ts/.tsx file under mobile/ (no node_modules needed).
 * Uses ts.transpileModule, which reports syntax errors only — run
 * typecheck-lite.sh for type errors.
 *
 * TypeScript is taken from the workspace if installed, else from
 * $TS_PATH or /opt/npm-tools/node_modules/typescript.
 */

const fs = require('fs');
const path = require('path');

function loadTs() {
  const candidates = [
    process.env.TS_PATH,
    path.join(__dirname, '..', 'node_modules', 'typescript'),
    '/opt/npm-tools/node_modules/typescript',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      // try next
    }
  }
  console.error('TypeScript not found. Run `npm install` in mobile/ or set TS_PATH.');
  process.exit(2);
}

const ts = loadTs();
const root = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.expo', '.git', 'ios', 'android', 'dist', '.tmp-typecheck']);

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const files = walk(root, []);
let failures = 0;

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const result = ts.transpileModule(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      isolatedModules: true,
    },
  });
  for (const d of result.diagnostics || []) {
    failures++;
    const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    if (d.file && d.start !== undefined) {
      const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
      console.error(`${path.relative(root, file)}:${line + 1}:${character + 1} TS${d.code}: ${msg}`);
    } else {
      console.error(`${path.relative(root, file)} TS${d.code}: ${msg}`);
    }
  }
}

if (failures) {
  console.error(`\ncheck: ${failures} syntax error(s) in ${files.length} files`);
  process.exit(1);
}
console.log(`check: ${files.length} files OK (TypeScript ${ts.version})`);
