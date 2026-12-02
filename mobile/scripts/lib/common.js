/**
 * Helpers shared by the consistency checks (check-routes, check-i18n,
 * check-imports, check-rtl). No dependencies beyond TypeScript, which is
 * found the same way as in check.js.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const APPS = ['customer', 'business'];
const SKIP_DIRS = new Set(['node_modules', '.expo', '.git', 'ios', 'android', 'dist', '.tmp-typecheck']);

function loadTs() {
  const candidates = [
    process.env.TS_PATH,
    path.join(ROOT, 'node_modules', 'typescript'),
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

/** Every .ts/.tsx file under `dir` (absolute paths). */
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(p, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(p);
    }
  }
  return out;
}

const rel = (p) => path.relative(ROOT, p);

/** 1-based line of a character offset. */
function lineOf(source, index) {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
}

/** Evaluates a catalog-style TS module (only `import type` allowed) and returns its exports. */
function evalTsModule(ts, file) {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  const req = (name) => {
    throw new Error(`${rel(file)}: runtime import of "${name}" is not supported in a catalog`);
  };
  new Function('module', 'exports', 'require', out)(mod, mod.exports, req);
  return mod.exports;
}

function report(name, problems, okMessage) {
  if (problems.length) {
    for (const p of problems) console.error(p);
    console.error(`\n${name}: ${problems.length} problem(s)`);
    return false;
  }
  console.log(`${name}: ${okMessage}`);
  return true;
}

module.exports = { ROOT, APPS, loadTs, walk, rel, lineOf, evalTsModule, report };
