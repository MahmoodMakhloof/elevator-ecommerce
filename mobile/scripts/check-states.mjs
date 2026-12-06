#!/usr/bin/env node
/**
 * Screen-state safety: a list screen must say what happens when there is
 * nothing to show and when loading fails.
 *
 * Flags every screen under apps/<app>/app that fetches (useApi / usePagedList /
 * useServerPagedList) or renders a list (FlatList / SectionList / FlashList) and
 *   - is a list screen (paged hook or FlatList-like) but never renders EmptyState
 *     or ScreenState (no empty state with a next step), or
 *   - never renders ErrorState / ScreenState nor passes an `onRetry` (no error + retry).
 * Layouts and +files are skipped. A deliberate exception goes in ALLOWLIST
 * below with the reason; remove the entry once the screen is fixed.
 *
 *   node scripts/check-states.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APPS = ['customer', 'business'];

/** `app-relative path` -> reason it is exempt. Keep this list small. */
const ALLOWLIST = {
  'customer/shop/index.tsx': 'sectioned storefront; empty rails are simply hidden, the categories request has its own ErrorState + retry',
  'customer/project/assistant.tsx': 'chat transcript (FlatList of messages); a failed send shows an inline message and keeps the draft, an empty chat shows suggestions',
  'business/assistant.tsx': 'chat transcript (FlatList of messages), same as the customer assistant: a failed send shows an inline message, an empty chat shows suggestions',
  'customer/project/tool.tsx': 'form/calculator; the estimate is advisory and a failure is shown inline by the estimate card',
  'customer/settings/country.tsx': 'static country picker; error with retry is handled, the list is never empty',
  'customer/shop/brand/[id].tsx': 'item list renders through ItemGrid, which owns the empty and error + retry states',
  'customer/shop/category/[id].tsx': 'item list renders through ItemGrid, which owns the empty and error + retry states',
  'customer/shop/cart.tsx': 'cart is local state, there is no request to fail; the empty cart has its own next step',
  'customer/shop/checkout.tsx': 'form with advisory lookups (saved addresses, wallet, loyalty); each degrades to hidden, payment options blocks submit',
  'business/(auth)/join.tsx': 'application form; the category list is optional and a submit failure keeps a persistent inline error',
  'customer/provider/contract/new.tsx': 'form; the candidates lookup is advisory and an empty list shows manual entry',
  'business/trader/coverage.tsx': 'checklist of platform sections; error + retry handled, the section list is never empty',
};

const FETCHES = /\buse(Api|PagedList|ServerPagedList)\s*[<(]|\b(FlatList|SectionList|FlashList)\b/;
/** Only list screens need an empty state; a detail screen that fetches needs just the error + retry. */
const IS_LIST = /\buse(PagedList|ServerPagedList)\s*[<(]|\b(FlatList|SectionList|FlashList)\b/;
const HAS_EMPTY = /\b(EmptyState|ScreenState)\b/;
const HAS_ERROR = /\b(ErrorState|ScreenState)\b|\bonRetry\b/;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(e.name) && !e.name.startsWith('_layout') && !e.name.startsWith('+')) out.push(p);
  }
  return out;
}

const problems = [];
const used = new Set();
for (const app of APPS) {
  const appDir = path.join(ROOT, 'apps', app, 'app');
  for (const file of walk(appDir)) {
    const key = `${app}/${path.relative(appDir, file).split(path.sep).join('/')}`;
    const src = fs.readFileSync(file, 'utf8');
    if (!FETCHES.test(src)) continue;
    const missing = [];
    if (IS_LIST.test(src) && !HAS_EMPTY.test(src)) missing.push('empty state (EmptyState / ScreenState)');
    if (!HAS_ERROR.test(src)) missing.push('error + retry (ErrorState / ScreenState / onRetry)');
    if (!missing.length) continue;
    if (key in ALLOWLIST) {
      used.add(key);
      continue;
    }
    problems.push(`${key}: missing ${missing.join(' and ')}`);
  }
}

for (const key of Object.keys(ALLOWLIST)) {
  if (!used.has(key)) problems.push(`${key}: stale ALLOWLIST entry (screen now passes or no longer exists) - remove it`);
}

if (problems.length) {
  console.error(`check-states: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('check-states: ok');
