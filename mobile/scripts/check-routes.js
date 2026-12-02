#!/usr/bin/env node
/**
 * Every literal navigation target in an app resolves to a route file under
 * that app's app/ directory, following Expo Router conventions:
 * - groups `(name)` are invisible in the URL but may be written explicitly
 *   (`/(trader)/finance`, needed where two groups share a path);
 * - `[param]` matches one segment, `[...rest]` one or more;
 * - `index` is the folder's own path; `_layout`, `+not-found`, `+native-intent`, `+html` are not routes.
 *
 * Literals are taken from: router.push/replace/navigate/dismissTo(…), href= / href:,
 * pathname:, <Redirect href>, requireAuth(…), and the app's helpers go(…), authed(…),
 * detail(…) (notification resolvers). Query strings and hashes are ignored.
 * Template strings with `${…}` are dynamic and skipped.
 *
 *   node scripts/check-routes.js
 */

const fs = require('fs');
const path = require('path');
const { ROOT, APPS, walk, rel, lineOf, report } = require('./lib/common');

const NOT_ROUTES = /^(_layout|\+not-found|\+native-intent|\+html|\+middleware)$/;

function routeFiles(appDir) {
  return walk(appDir)
    .map((f) => path.relative(appDir, f).replace(/\\/g, '/').replace(/\.(tsx|ts)$/, ''))
    .filter((r) => !NOT_ROUTES.test(r.split('/').pop()))
    .map((r) => {
      const segs = r.split('/');
      if (segs[segs.length - 1] === 'index') segs.pop();
      return segs;
    });
}

const isGroup = (s) => /^\(.+\)$/.test(s);

/** Does the href segment list match the file segment list? */
function matches(fileSegs, hrefSegs) {
  if (!fileSegs.length) return !hrefSegs.length;
  const [f, ...fRest] = fileSegs;
  if (isGroup(f)) {
    // Written explicitly, or invisible.
    if (hrefSegs[0] === f && matches(fRest, hrefSegs.slice(1))) return true;
    return matches(fRest, hrefSegs);
  }
  if (!hrefSegs.length) return false;
  const [h, ...hRest] = hrefSegs;
  if (/^\[\.\.\..+\]$/.test(f)) {
    for (let n = 1; n <= hrefSegs.length; n++) if (matches(fRest, hrefSegs.slice(n))) return true;
    return false;
  }
  if (/^\[.+\]$/.test(f)) return matches(fRest, hRest);
  return f === h && matches(fRest, hRest);
}

const CONTEXT =
  /(?:\b(?:push|replace|navigate|dismissTo|go|authed|requireAuth|detail)\s*\(\s*(?:\{\s*pathname\s*:\s*)?|\bhref\s*[=:]\s*\{?\s*|\bpathname\s*:\s*)(['"`])(\/[^'"`]*)\1/g;

function check() {
  const problems = [];
  let checked = 0;
  for (const app of APPS) {
    const appRoot = path.join(ROOT, 'apps', app);
    const files = routeFiles(path.join(appRoot, 'app'));
    const sources = [...walk(path.join(appRoot, 'app')), ...walk(path.join(appRoot, 'src'))];
    for (const file of sources) {
      const source = fs.readFileSync(file, 'utf8');
      let m;
      CONTEXT.lastIndex = 0;
      while ((m = CONTEXT.exec(source))) {
        const raw = m[2];
        if (m[1] === '`' && raw.includes('${')) continue;
        const pathOnly = raw.split(/[?#]/)[0];
        const segs = pathOnly.split('/').filter(Boolean);
        checked++;
        if (!files.some((f) => matches(f, segs))) {
          problems.push(`${rel(file)}:${lineOf(source, m.index)} route "${raw}" has no file in apps/${app}/app`);
        }
      }
    }
  }
  return report('check-routes', problems, `${checked} literal route(s) resolve`);
}

if (!check()) process.exit(1);
