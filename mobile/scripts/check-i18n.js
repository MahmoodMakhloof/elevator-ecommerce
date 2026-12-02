#!/usr/bin/env node
/**
 * i18n consistency for both apps:
 *  1. every key used in code exists in BOTH the ar and en catalogs of that app
 *     (app namespaces + `common` from core). Keys are taken from t('…') /
 *     getT()('…') literals, from string literals shaped like a key of a known
 *     namespace (`'trader.screens.returns'` in a config array), and from
 *     template prefixes (t(`store.status.${s}`) → `store.status` must be an object);
 *  2. ar and en have the same keys (a plural leaf counts as one key);
 *  3. no hard-coded user-facing text in app code: JSX text, toast/Alert literals, user-facing JSX
 *     attributes (title, label, placeholder, message, accessibilityLabel…) with
 *     a literal string, and any string literal containing Arabic letters
 *     outside the catalogs. Data that is not UI copy (currency symbols, native
 *     language names, search normalisation) opts out with a `i18n-ignore-file`
 *     comment in the file or `i18n-ignore` on the line (or the line above).
 *     A placeholder that is a single example token ("01xxxxxxxxx") is allowed.
 *
 *   node scripts/check-i18n.js
 */

const fs = require('fs');
const path = require('path');
const { ROOT, APPS, loadTs, walk, rel, evalTsModule, report } = require('./lib/common');

const ts = loadTs();
const LANGS = ['ar', 'en'];
const PLURAL = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
const USER_FACING_ATTRS = new Set([
  'title', 'label', 'placeholder', 'message', 'subtitle', 'hint', 'accessibilityLabel', 'accessibilityHint', 'emptyText', 'confirmLabel', 'cancelLabel',
]);
const ARABIC = /[؀-ۿ]/;

const isPlural = (v) => v && typeof v === 'object' && 'other' in v && Object.keys(v).every((k) => PLURAL.has(k));

function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string' || isPlural(v)) out.leaves.add(key);
    else if (v && typeof v === 'object') {
      out.objects.add(key);
      flatten(v, key, out);
    }
  }
  return out;
}

function loadCatalogs(app) {
  const result = {};
  for (const lang of LANGS) {
    const flat = { leaves: new Set(), objects: new Set() };
    const common = evalTsModule(ts, path.join(ROOT, 'packages/core/src/i18n/common', `${lang}.ts`)).common;
    flatten({ common }, '', flat);
    const dir = path.join(ROOT, 'apps', app, 'i18n', lang);
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const mod = evalTsModule(ts, path.join(dir, f));
      for (const [ns, value] of Object.entries(mod)) flatten({ [ns]: value }, '', flat);
    }
    result[lang] = flat;
  }
  return result;
}

function scanFile(file, namespaces) {
  const source = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const keys = []; // { key, line, kind: 'leaf'|'prefix'|'loose' }
  const hardcoded = [];
  const ignoreFile = source.includes('i18n-ignore-file');
  const srcLines = source.split('\n');
  const ignored = (n) => ignoreFile || /i18n-ignore(?!-file)/.test(srcLines[n - 1] || '') || /i18n-ignore(?!-file)/.test(srcLines[n - 2] || '');
  const nsRe = new RegExp(`^(${namespaces.join('|')})(\\.[A-Za-z0-9_-]+)+$`);
  const line = (node) => sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;

  const isTCall = (call) => {
    const e = call.expression;
    if (ts.isIdentifier(e) && e.text === 't') return true;
    if (ts.isPropertyAccessExpression(e) && e.name.text === 't') return true;
    // getT()('key')
    return ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'getT';
  };

  function visit(node) {
    if (ts.isCallExpression(node) && isTCall(node) && node.arguments.length) {
      const a = node.arguments[0];
      if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) keys.push({ key: a.text, line: line(a), kind: 'leaf' });
      else if (ts.isTemplateExpression(a)) {
        const head = a.head.text;
        const prefix = head.endsWith('.') ? head.slice(0, -1) : head.slice(0, head.lastIndexOf('.'));
        if (prefix) keys.push({ key: prefix, line: line(a), kind: 'prefix' });
      }
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && nsRe.test(node.text)) {
      const parent = node.parent;
      const isTArg = parent && ts.isCallExpression(parent) && isTCall(parent);
      const isImport = parent && (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent));
      if (!isTArg && !isImport) keys.push({ key: node.text, line: line(node), kind: 'loose' });
    }

    // Hard-coded text
    if (ts.isCallExpression(node) && /^(toast\.(success|error|info)|Alert\.alert|Share\.share)$/.test(node.expression.getText())) {
      const a = node.arguments[0];
      if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) && /[A-Za-z]/.test(a.text) && !ignored(line(a))) {
        hardcoded.push(`${rel(file)}:${line(a)} ${node.expression.getText()}("${a.text.slice(0, 40)}")`);
      }
    }
    if (ts.isJsxText(node)) {
      const text = node.getText().trim();
      if (/[A-Za-z\u0600-\u06FF]/.test(text) && !ignored(line(node))) hardcoded.push(`${rel(file)}:${line(node)} JSX text "${text.slice(0, 40)}"`);
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText();
      let lit = null;
      if (ts.isStringLiteral(node.initializer)) lit = node.initializer;
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression && ts.isStringLiteral(node.initializer.expression)) lit = node.initializer.expression;
      const exampleToken = name === 'placeholder' && !!lit && !/\s/.test(lit.text) && !ARABIC.test(lit.text);
      if (lit && USER_FACING_ATTRS.has(name) && /[A-Za-z\u0600-\u06FF]/.test(lit.text) && !exampleToken && !ignored(line(node))) {
        hardcoded.push(`${rel(file)}:${line(node)} ${name}="${lit.text.slice(0, 40)}"`);
      }
    } else if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) &&
      ARABIC.test(node.text) &&
      !ignored(line(node))
    ) {
      hardcoded.push(`${rel(file)}:${line(node)} Arabic literal "${node.text.slice(0, 40)}"`);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return { keys, hardcoded };
}

function check() {
  const problems = [];
  let used = 0;
  for (const app of APPS) {
    const catalogs = loadCatalogs(app);
    const namespaces = [...new Set([...catalogs.ar.leaves].map((k) => k.split('.')[0]))];

    // 1. used keys
    const appRoot = path.join(ROOT, 'apps', app);
    const files = [...walk(path.join(appRoot, 'app')), ...walk(path.join(appRoot, 'src'))];
    for (const file of files) {
      const { keys, hardcoded } = scanFile(file, namespaces);
      problems.push(...hardcoded);
      for (const { key, line, kind } of keys) {
        used++;
        for (const lang of LANGS) {
          const c = catalogs[lang];
          const ok = kind === 'prefix' ? c.objects.has(key) : kind === 'leaf' ? c.leaves.has(key) : c.leaves.has(key) || c.objects.has(key);
          if (!ok) problems.push(`${rel(file)}:${line} ${kind === 'prefix' ? 'key prefix' : 'key'} "${key}" missing in ${app} ${lang}`);
        }
      }
    }

    // 2. parity (one report per app)
    for (const [a, b] of [['ar', 'en'], ['en', 'ar']]) {
      for (const k of catalogs[a].leaves) {
        if (!catalogs[b].leaves.has(k)) problems.push(`apps/${app}/i18n: "${k}" exists in ${a} but not in ${b}`);
      }
    }
  }

  // Core: only `common.*` may be used (core has no app catalogs).
  const coreCatalogs = { ar: flatten({ common: evalTsModule(ts, path.join(ROOT, 'packages/core/src/i18n/common/ar.ts')).common }, '', { leaves: new Set(), objects: new Set() }) };
  coreCatalogs.en = flatten({ common: evalTsModule(ts, path.join(ROOT, 'packages/core/src/i18n/common/en.ts')).common }, '', { leaves: new Set(), objects: new Set() });
  for (const file of walk(path.join(ROOT, 'packages/core/src')).filter((f) => !f.includes(`${path.sep}i18n${path.sep}common${path.sep}`))) {
    const { keys, hardcoded } = scanFile(file, ['common']);
    problems.push(...hardcoded);
    for (const { key, line, kind } of keys) {
      used++;
      for (const lang of LANGS) {
        const c = coreCatalogs[lang];
        const ok = kind === 'prefix' ? c.objects.has(key) : c.leaves.has(key) || (kind === 'loose' && c.objects.has(key));
        if (!ok) problems.push(`${rel(file)}:${line} key "${key}" missing in core common ${lang}`);
      }
    }
  }
  return report('check-i18n', problems, `${used} key reference(s) found in ar + en; no hard-coded UI text`);
}

if (!check()) process.exit(1);
