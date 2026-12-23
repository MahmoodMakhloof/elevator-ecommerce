#!/usr/bin/env node
/**
 * Icon names: every icon name used in the apps must be in the core icon map
 * (packages/core/src/ui/iconMap.ts), and every map target must be a real glyph
 * of its font. The map translates the app-facing names (Ionicons-style, kept for
 * API stability) to Feather — the set Lucide (website) forked from — with a few
 * documented fallbacks (FontAwesome brand / filled glyphs, MaterialCommunityIcons).
 *
 * Usages found (AST, apps/ + packages/):
 *  - <Icon name={…}/>: the literals the expression can yield (ternary branches, ??, ||);
 *  - JSX attributes icon / leading / trailing on any element;
 *  - object properties icon / leading / iconName / outline / filled;
 *  - `'x' as IconName`, tabIcon('a', 'b');
 *  - initializers of declarations typed with IconName (Record<…, IconName>, IconName[])
 *    and literal returns of functions returning IconName;
 *  - any literal shaped like an Ionicons name (`*-outline`, `*-sharp`, `logo-*`).
 * A deliberate non-icon literal carries `icon-ignore` on its line.
 *
 *   node scripts/check-icons.js [--list]
 */

const fs = require('fs');
const path = require('path');
const { ROOT, loadTs, walk, rel, report } = require('./lib/common');

const ts = loadTs();
const MAP_FILE = path.join(ROOT, 'packages/core/src/ui/iconMap.ts');

/** Feather 4.29 glyph names (react-native-vector-icons Feather.json). */
const FEATHER = new Set(
  `activity airplay alert-circle alert-octagon alert-triangle align-center align-justify align-left align-right anchor
  aperture archive arrow-down arrow-down-circle arrow-down-left arrow-down-right arrow-left arrow-left-circle arrow-right
  arrow-right-circle arrow-up arrow-up-circle arrow-up-left arrow-up-right at-sign award bar-chart bar-chart-2 battery
  battery-charging bell bell-off bluetooth bold book book-open bookmark box briefcase calendar camera camera-off cast check
  check-circle check-square chevron-down chevron-left chevron-right chevron-up chevrons-down chevrons-left chevrons-right
  chevrons-up chrome circle clipboard clock cloud cloud-drizzle cloud-lightning cloud-off cloud-rain cloud-snow code codepen
  codesandbox coffee columns command compass copy corner-down-left corner-down-right corner-left-down corner-left-up
  corner-right-down corner-right-up corner-up-left corner-up-right cpu credit-card crop crosshair database delete disc divide
  divide-circle divide-square dollar-sign download download-cloud dribbble droplet edit edit-2 edit-3 external-link eye eye-off
  facebook fast-forward feather figma file file-minus file-plus file-text film filter flag folder folder-minus folder-plus
  framer frown gift git-branch git-commit git-merge git-pull-request github gitlab globe grid hard-drive hash headphones heart
  help-circle hexagon home image inbox info instagram italic key layers layout life-buoy link link-2 linkedin list loader lock
  log-in log-out mail map map-pin maximize maximize-2 meh menu message-circle message-square mic mic-off minimize minimize-2
  minus minus-circle minus-square monitor moon more-horizontal more-vertical mouse-pointer move music navigation navigation-2
  octagon package paperclip pause pause-circle pen-tool percent phone phone-call phone-forwarded phone-incoming phone-missed
  phone-off phone-outgoing pie-chart play play-circle plus plus-circle plus-square pocket power printer radio refresh-ccw
  refresh-cw repeat rewind rotate-ccw rotate-cw rss save scissors search send server settings share share-2 shield shield-off
  shopping-bag shopping-cart shuffle sidebar skip-back skip-forward slack slash sliders smartphone smile speaker square star
  stop-circle sun sunrise sunset table tablet tag target terminal thermometer thumbs-down thumbs-up toggle-left toggle-right
  tool trash trash-2 trello trending-down trending-up triangle truck tv twitch twitter type umbrella underline unlock upload
  upload-cloud user user-check user-minus user-plus user-x users video video-off voicemail volume volume-1 volume-2 volume-x
  watch wifi wifi-off wind x x-circle x-octagon x-square youtube zap zap-off zoom-in zoom-out`.split(/\s+/).filter(Boolean),
);
/** The only fallback glyphs allowed (keep tiny; each is documented in iconMap.ts). */
const FALLBACKS = {
  fa: new Set(['whatsapp', 'star', 'star-half-o', 'heart', 'circle']),
  mci: new Set(['elevator-passenger', 'calculator-variant-outline', 'office-building-outline', 'storefront-outline', 'wallet-outline', 'check-decagram-outline']),
};

const ICON_PROPS = new Set(['icon', 'leading', 'trailing', 'iconName', 'outline', 'filled']);
const IONIC_SHAPE = /^([a-z0-9]+-)*[a-z0-9]+-(outline|sharp)$|^logo-[a-z0-9-]+$/;

/** Reads ICON_MAP from iconMap.ts: { name: [set, glyph] }. */
function loadMap() {
  const source = fs.readFileSync(MAP_FILE, 'utf8');
  const sf = ts.createSourceFile(MAP_FILE, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const map = new Map();
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText() === 'ICON_MAP' && node.initializer) {
      let init = node.initializer;
      while (ts.isAsExpression(init) || ts.isSatisfiesExpression?.(init) || ts.isParenthesizedExpression(init)) init = init.expression;
      for (const p of init.properties) {
        if (!ts.isPropertyAssignment(p)) continue;
        const key = p.name.getText().replace(/['"]/g, '');
        const v = p.initializer;
        if (ts.isStringLiteral(v)) map.set(key, ['feather', v.text]);
        else if (ts.isArrayLiteralExpression(v) && v.elements.length === 2) {
          map.set(key, v.elements.map((e) => (ts.isStringLiteral(e) ? e.text : e.getText())));
        } else map.set(key, ['?', v.getText()]);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return map;
}

/** Literals an expression can evaluate to (ternaries, ??, ||, parentheses, `as`). */
function valueLiterals(node, out = []) {
  if (!node) return out;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(node);
  else if (ts.isConditionalExpression(node)) {
    valueLiterals(node.whenTrue, out);
    valueLiterals(node.whenFalse, out);
  } else if (ts.isBinaryExpression(node) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind)) {
    valueLiterals(node.left, out);
    valueLiterals(node.right, out);
  } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) valueLiterals(node.expression, out);
  else if (ts.isJsxExpression(node)) valueLiterals(node.expression, out);
  else if (ts.isObjectLiteralExpression(node)) {
    // Record<K, IconName> initializer: the values (objects inside are left to the icon-prop rule).
    for (const el of node.properties) if (ts.isPropertyAssignment(el) && !ts.isObjectLiteralExpression(el.initializer)) valueLiterals(el.initializer, out);
  } else if (ts.isArrayLiteralExpression(node)) {
    // IconName[]: the elements that are not objects.
    for (const el of node.elements) if (!ts.isObjectLiteralExpression(el)) valueLiterals(el, out);
  }
  return out;
}

function collectUsages() {
  const uses = []; // { name, where }
  const files = walk(path.join(ROOT, 'apps')).concat(walk(path.join(ROOT, 'packages')));
  for (const file of files) {
    if (file === MAP_FILE) continue;
    const source = fs.readFileSync(file, 'utf8');
    const lines = source.split('\n');
    const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
    const seen = new Set();
    const add = (lit) => {
      if (seen.has(lit.pos)) return;
      seen.add(lit.pos);
      const line = sf.getLineAndCharacterOfPosition(lit.getStart()).line + 1;
      if (/icon-ignore/.test(lines[line - 1] || '')) return;
      uses.push({ name: lit.text, where: `${rel(file)}:${line}` });
    };
    const typedIcon = (t) => !!t && /\bIconName\b/.test(t.getText());
    const visit = (node) => {
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === 'Icon') {
        for (const a of node.attributes.properties) {
          if (ts.isJsxAttribute(a) && a.name.getText() === 'name' && a.initializer) valueLiterals(a.initializer).forEach(add);
        }
      }
      if (ts.isJsxAttribute(node) && ['icon', 'leading', 'trailing'].includes(node.name.getText()) && node.initializer) {
        valueLiterals(node.initializer).forEach(add);
      }
      if (ts.isPropertyAssignment(node) && ICON_PROPS.has(node.name.getText().replace(/['"]/g, '')) && !ts.isObjectLiteralExpression(node.initializer)) {
        valueLiterals(node.initializer).forEach(add);
      }
      if (ts.isAsExpression(node) && typedIcon(node.type)) valueLiterals(node.expression).forEach(add);
      if (ts.isCallExpression(node) && node.expression.getText() === 'tabIcon') node.arguments.forEach((a) => valueLiterals(a).forEach(add));
      if ((ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) && typedIcon(node.type) && node.initializer) {
        valueLiterals(node.initializer).forEach(add);
      }
      if ((ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node)) && node.type && /^IconName$/.test(node.type.getText().trim())) {
        const walkReturns = (n) => {
          if (ts.isReturnStatement(n) && n.expression) valueLiterals(n.expression).forEach(add);
          if (n !== node && (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n))) return;
          ts.forEachChild(n, walkReturns);
        };
        if (node.body && !ts.isBlock(node.body)) valueLiterals(node.body).forEach(add);
        else if (node.body) ts.forEachChild(node.body, walkReturns);
      }
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && IONIC_SHAPE.test(node.text)) add(node);
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return uses;
}

function check() {
  const problems = [];
  const map = loadMap();
  if (!map.size) problems.push(`${rel(MAP_FILE)}: ICON_MAP not found or empty`);
  for (const [name, [set, glyph]] of map) {
    const ok = set === 'feather' ? FEATHER.has(glyph) : FALLBACKS[set]?.has(glyph);
    if (!ok) problems.push(`${rel(MAP_FILE)}: "${name}" → ${set}:${glyph} is not an allowed glyph`);
  }
  const uses = collectUsages();
  for (const u of uses) {
    if (!map.has(u.name)) problems.push(`${u.where} icon "${u.name}" is not in ICON_MAP (packages/core/src/ui/iconMap.ts)`);
  }
  if (process.argv.includes('--list')) {
    console.log([...new Set(uses.map((u) => u.name))].sort().join('\n'));
    return true;
  }
  return report('check-icons', problems, `${new Set(uses.map((u) => u.name)).size} icon names used, all mapped (${map.size} in the map)`);
}

process.exit(check() ? 0 : 1);
