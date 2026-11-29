#!/usr/bin/env node
/**
 * Import hygiene for the workspaces:
 *  1. every name imported from '@montra/core' is exported by packages/core/src/index.ts,
 *     and nothing deep-imports '@montra/core/…';
 *  2. every package an app imports (its own code + core, which runs inside it)
 *     is in that app's package.json dependencies; core's own imports are in its
 *     peerDependencies;
 *  3. `expo` and every `expo-*` dependency is pinned `~58.0.0` (SDK 58).
 *
 *   node scripts/check-imports.js
 */

const fs = require('fs');
const path = require('path');
const { builtinModules } = require('module');
const { ROOT, APPS, loadTs, walk, rel, report } = require('./lib/common');

const ts = loadTs();
const SDK_RANGE = '~58.0.0';
const BUILTINS = new Set([...builtinModules, ...builtinModules.map((m) => `node:${m}`)]);

function coreExports() {
  const index = path.join(ROOT, 'packages/core/src/index.ts');
  const program = ts.createProgram([index], {
    noEmit: true,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    noLib: true,
  });
  const checker = program.getTypeChecker();
  const sym = checker.getSymbolAtLocation(program.getSourceFile(index));
  return new Set(checker.getExportsOfModule(sym).map((s) => s.name));
}

/** { module, names: [{ name, line }] } for each import/export-from in a file. */
function importsOf(file) {
  const source = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const line = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const names = [];
      const clause = ts.isImportDeclaration(node) ? node.importClause : null;
      const bindings = clause ? clause.namedBindings : node.exportClause;
      if (bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings))) {
        for (const el of bindings.elements) names.push({ name: (el.propertyName || el.name).text, line: line(el) });
      }
      out.push({ module: node.moduleSpecifier.text, names, line: line(node) });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      out.push({ module: node.arguments[0].text, names: [], line: line(node) });
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      out.push({ module: node.arguments[0].text, names: [], line: line(node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** 'expo-router' → 'expo-router'; '@expo/vector-icons/Ionicons' → '@expo/vector-icons'; 'expo/config' → 'expo'. */
function packageName(spec) {
  if (spec.startsWith('.') || spec.startsWith('/')) return null;
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

function check() {
  const problems = [];
  const exported = coreExports();
  const readPkg = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p, 'package.json'), 'utf8'));

  // Core's own imports → peerDependencies.
  const corePkg = readPkg('packages/core');
  const corePeers = new Set(Object.keys(corePkg.peerDependencies || {}));
  const coreModules = new Map();
  for (const file of walk(path.join(ROOT, 'packages/core/src'))) {
    for (const imp of importsOf(file)) {
      const pkg = packageName(imp.module);
      if (!pkg || BUILTINS.has(pkg)) continue;
      if (!coreModules.has(pkg)) coreModules.set(pkg, `${rel(file)}:${imp.line}`);
    }
  }
  for (const [pkg, where] of coreModules) {
    if (!corePeers.has(pkg)) problems.push(`${where} core imports "${pkg}" but packages/core/package.json has no peerDependency for it`);
  }

  for (const app of APPS) {
    const appDir = path.join('apps', app);
    const pkgJson = readPkg(appDir);
    const deps = { ...(pkgJson.dependencies || {}) };
    const devDeps = pkgJson.devDependencies || {};
    const files = [...walk(path.join(ROOT, appDir, 'app')), ...walk(path.join(ROOT, appDir, 'src')), ...walk(path.join(ROOT, appDir, 'i18n'))];
    const configFile = path.join(ROOT, appDir, 'app.config.ts');
    const needed = new Map(coreModules); // core runs inside the app bundle

    for (const file of files) {
      for (const imp of importsOf(file)) {
        if (imp.module === '@montra/core') {
          for (const { name, line } of imp.names) {
            if (!exported.has(name)) problems.push(`${rel(file)}:${line} "${name}" is not exported from @montra/core (packages/core/src/index.ts)`);
          }
          continue;
        }
        if (imp.module.startsWith('@montra/core/')) {
          problems.push(`${rel(file)}:${imp.line} deep import "${imp.module}": import from '@montra/core'`);
          continue;
        }
        const pkg = packageName(imp.module);
        if (!pkg || BUILTINS.has(pkg)) continue;
        if (!needed.has(pkg)) needed.set(pkg, `${rel(file)}:${imp.line}`);
      }
    }
    // app.config.ts runs in node at build time: its packages may be dev dependencies.
    for (const imp of importsOf(configFile)) {
      const pkg = packageName(imp.module);
      if (pkg && !BUILTINS.has(pkg) && !deps[pkg] && !devDeps[pkg]) problems.push(`${rel(configFile)}:${imp.line} imports "${pkg}" missing from ${appDir}/package.json`);
    }
    for (const [pkg, where] of needed) {
      if (!deps[pkg]) problems.push(`${where} needs "${pkg}" but ${appDir}/package.json does not depend on it`);
    }
    for (const [pkg, range] of Object.entries(deps)) {
      if ((pkg === 'expo' || pkg.startsWith('expo-')) && range !== SDK_RANGE) {
        problems.push(`${appDir}/package.json: "${pkg}": "${range}" should be "${SDK_RANGE}" (SDK 58)`);
      }
    }
  }
  return report('check-imports', problems, `core exports ${exported.size} names; imports, dependencies and SDK pins are consistent`);
}

if (!check()) process.exit(1);
