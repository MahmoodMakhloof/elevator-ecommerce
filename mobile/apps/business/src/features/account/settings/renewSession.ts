/**
 * A credential change (email or password) bumps the user's tokenVersion on the
 * server: every session, this app's Bearer token included, dies at once, and
 * the replacement token goes out as a web cookie the app never reads. So the
 * change and an immediate re-sign-in (POST /auth/login, client 'app') run
 * together inside core's `holdSessionWhile`, which keeps the 401s of that
 * window (and a wrong current password on /auth/change-password) from
 * signing the user out.
 */

import { authApi, holdSessionWhile, useSession } from '@montra/core';

export type RenewOutcome = 'renewed' | 'signedOut';

/**
 * Runs `change`; if it throws, nothing changed and the error is rethrown. If it
 * succeeds, signs in again with `email` + `password`. Should that fail (network,
 * lockout), the old token is already dead: sign out locally and report
 * 'signedOut' so the screen can tell the user to sign in with the new details.
 */
export async function changeCredentialsAndRenew(change: () => Promise<unknown>, signInWith: () => { email: string; password: string }): Promise<RenewOutcome> {
  return holdSessionWhile(async () => {
    await change();
    const { email, password } = signInWith();
    try {
      const session = await authApi.login(email, password);
      await useSession.getState().signIn(session);
      return 'renewed' as const;
    } catch {
      await useSession.getState().signOut();
      return 'signedOut' as const;
    }
  });
}
