/** The sign-in modal's rules. Run: node --experimental-strip-types --test src/lib/auth-routes.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAuthPath, leaveSignIn, safeReturnTo } from './authRoutes.ts';

test('every step of the modal is an auth path, app screens are not', () => {
  for (const p of ['/sign-in', '/sign-in-email', '/sign-in?returnTo=%2F', '/(auth)/sign-in', '/welcome', '/profile', '/verify', '/status']) {
    assert.equal(isAuthPath(p), true, p);
  }
  for (const p of ['/', '/settings/profile', '/provider/profile', '/tender/new', '/profiles', '/request/new', null, undefined]) {
    assert.equal(isAuthPath(p), false, String(p));
  }
});

test('a return target is an in-app path outside the modal', () => {
  assert.equal(safeReturnTo('/shop/checkout?x=1'), '/shop/checkout?x=1');
  for (const p of ['//evil.example', '/\\evil.example', 'https://evil.example', '/sign-in', '/(auth)/welcome', '/verify', '', null, 5]) {
    assert.equal(safeReturnTo(p), null, String(p));
  }
});

test('leaving without signing in closes the modal, whatever page asked for the account', () => {
  for (const returnTo of ['/shop/checkout', '/tender/new', undefined]) {
    assert.deepEqual(leaveSignIn({ signedIn: false, returnTo, from: '/shop/cart', underneath: true }), { kind: 'close' });
  }
  assert.deepEqual(leaveSignIn({ signedIn: false, returnTo: '/shop/checkout', from: undefined, underneath: false }), { kind: 'replace', to: '/' });
});

test('signed in: the screen underneath is kept, another target takes the place of the modal', () => {
  const stay = { kind: 'close' };
  assert.deepEqual(leaveSignIn({ signedIn: true, returnTo: '/request/new', from: '/request/new', underneath: true }), stay);
  assert.deepEqual(leaveSignIn({ signedIn: true, returnTo: '/request/new?mode=camera', from: '/request/new', underneath: true }), stay);
  assert.deepEqual(leaveSignIn({ signedIn: true, returnTo: undefined, from: undefined, underneath: true }), stay);
  assert.deepEqual(leaveSignIn({ signedIn: true, returnTo: '/shop/checkout', from: '/shop/cart', underneath: true }), { kind: 'replace', to: '/shop/checkout' });
  assert.deepEqual(leaveSignIn({ signedIn: true, returnTo: '/used/5', from: '/used/5', underneath: false }), { kind: 'replace', to: '/used/5' });
  assert.deepEqual(leaveSignIn({ signedIn: true, returnTo: '/sign-in', from: undefined, underneath: false }), { kind: 'replace', to: '/' });
});
