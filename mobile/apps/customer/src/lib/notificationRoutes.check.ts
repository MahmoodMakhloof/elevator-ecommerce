/**
 * Unit-style check of the push → route map (no jest in mobile/). Not imported by the app.
 * Run from mobile/: /opt/npm-tools/node_modules/.bin/tsx apps/customer/src/lib/notificationRoutes.check.ts
 *
 * Contract: the backend's «هل اشتريت؟» push (market.deal) carries
 * `{ screen: 'request', action: 'deal', id: <requestId> }`; it must open the request with the T-Deal sheet.
 */

import { resolveNotification } from './notificationRoutes';

// No node types in the app's tsconfig: a tiny structural assert instead of node:assert.
const assert = {
  deepEqual(actual: unknown, expected: unknown) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) throw new Error(`expected ${e}, got ${a}`);
  },
  equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(`expected ${String(expected)}, got ${String(actual)}`);
  },
};

// Backend payload (v2/backend): { screen: 'request', id, action: 'deal', notificationId }.
const deal = resolveNotification({ screen: 'request', action: 'deal', id: 'r1', notificationId: 'n1' });
assert.deepEqual(deal, { pathname: '/request/[id]', params: { id: 'r1', deal: '1' } });

// `requestId` is accepted as a fallback for the id.
assert.deepEqual(resolveNotification({ screen: 'request', action: 'deal', requestId: 'r2' }), {
  pathname: '/request/[id]',
  params: { id: 'r2', deal: '1' },
});

// Without the action it is a plain request push (no sheet).
assert.deepEqual(resolveNotification({ screen: 'request', id: 'r3' }), { pathname: '/request/[id]', params: { id: 'r3' } });

// A deal push without an id falls back to the requests list.
assert.equal(resolveNotification({ screen: 'request', action: 'deal' }), '/requests');

// Unknown screens open the inbox.
assert.equal(resolveNotification({ screen: 'nope' }), '/inbox');


// Support replies open the ticket thread (the customer app has its own support screens).
assert.deepEqual(resolveNotification({ screen: 'support-ticket', id: 't1' }), { pathname: '/support/[id]', params: { id: 't1' } });
assert.equal(resolveNotification({ screen: 'support-ticket' }), '/support');

// Wallet: plain pushes open the history; «سحب الرصيد» answers open the withdrawals tab.
assert.equal(resolveNotification({ screen: 'wallet' }), '/shop/wallet');
assert.deepEqual(resolveNotification({ screen: 'wallet', id: 'w1', withdrawalId: 'w1', tab: 'withdrawals' }), {
  pathname: '/shop/wallet',
  params: { tab: 'withdrawals', withdrawalId: 'w1' },
});

console.log('notificationRoutes.check: ok');
