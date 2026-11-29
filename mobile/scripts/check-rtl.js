#!/usr/bin/env node
/**
 * RTL safety (the apps are Arabic-first): layout must use logical sides.
 *  - no physical style keys: left/right, margin|padding|border…Left/Right,
 *    border…Left/RightRadius → use start/end, marginStart, borderTopStartRadius…
 *    (hitSlop / pressRetentionOffset objects are symmetric and allowed);
 *  - no `flexDirection: 'row-reverse'` (row already mirrors in RTL);
 *  - no mirroring hacks with `scaleX: -1` (use <Icon flipRTL/>).
 * textAlign 'left'/'right' is allowed: React Native swaps it in RTL layouts.
 * A deliberate exception carries `rtl-ignore` on the line.
 *
 *   node scripts/check-rtl.js
 */

const fs = require('fs');
const path = require('path');
const { ROOT, loadTs, walk, rel, report } = require('./lib/common');

const ts = loadTs();
const PHYSICAL = /^(left|right|(margin|padding)(Left|Right)|border(Left|Right)(Width|Color|Style)?|border(Top|Bottom)(Left|Right)Radius)$/;
const SYMMETRIC_PARENTS = new Set(['hitSlop', 'pressRetentionOffset', 'contentInset', 'scrollIndicatorInsets']);

function parentName(obj) {
  const p = obj.parent;
  if (!p) return null;
  if (ts.isPropertyAssignment(p)) return p.name.getText();
  if (ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent)) return p.parent.name.getText();
  return null;
}

function check() {
  const problems = [];
  const files = walk(path.join(ROOT, 'apps')).concat(walk(path.join(ROOT, 'packages')));
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const lines = source.split('\n');
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const at = (node) => sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const skip = (n) => /rtl-ignore/.test(lines[n - 1] || '');
    const visit = (node) => {
      if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
        const name = node.name.getText().replace(/['"]/g, '');
        const obj = node.parent;
        if (PHYSICAL.test(name) && ts.isObjectLiteralExpression(obj) && !SYMMETRIC_PARENTS.has(parentName(obj)) && !skip(at(node))) {
          problems.push(`${rel(file)}:${at(node)} physical style "${name}" — use start/end`);
        }
        if (name === 'flexDirection' && ts.isPropertyAssignment(node) && /row-reverse/.test(node.initializer.getText()) && !skip(at(node))) {
          problems.push(`${rel(file)}:${at(node)} flexDirection 'row-reverse' — 'row' already mirrors in RTL`);
        }
        if (name === 'scaleX' && ts.isPropertyAssignment(node) && /-\s*1/.test(node.initializer.getText()) && !skip(at(node))) {
          problems.push(`${rel(file)}:${at(node)} scaleX: -1 mirroring hack — use <Icon flipRTL/>`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return report('check-rtl', problems, 'no physical left/right styles or mirroring hacks');
}

if (!check()) process.exit(1);
