/**
 * Session store (zustand). The token lives in SecureStore; the user and a
 * trimmed trader profile are cached too so the app opens instantly — and
 * offline — on weak networks, then refreshes in the background.
 */

import { create } from 'zustand';
import { configureApi, isApiError } from '../api/http';
import * as authApi from '../api/auth';
import type { TraderProfile, User } from '../api/auth';
import { getItem, getJson, setItem, setJson, StorageKeys } from '../storage';
import { isBusiness } from './roles';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

export interface SessionState {
  status: SessionStatus;
  token: string | null;
  user: User | null;
  traderProfile: TraderProfile | null;
  /** Reads the stored session once at startup. Safe to call more than once. */
  hydrate: () => Promise<void>;
  signIn: (session: { token: string; user: User; traderProfile?: TraderProfile | null }) => Promise<void>;
  /** Local sign-out. Runs registered sign-out hooks (push unregistration) first. */
  signOut: () => Promise<void>;
  /** Re-fetches the user (and trader profile for business roles). */
  refreshMe: () => Promise<void>;
}

/** Keep only what screens read, so the cached JSON stays well under SecureStore limits. */
function trimProfile(p: TraderProfile | null | undefined): TraderProfile | null {
  if (!p) return null;
  return {
    id: p.id,
    companyName: p.companyName,
    logo: p.logo ?? null,
    isVerified: p.isVerified,
    isActive: p.isActive,
    countryCode: p.countryCode,
    rating: p.rating,
  };
}

type SignOutHook = (token: string) => Promise<void> | void;
const signOutHooks = new Set<SignOutHook>();

/** Lets push.ts unregister the device without session.ts importing expo-notifications. */
export function onBeforeSignOut(hook: SignOutHook): () => void {
  signOutHooks.add(hook);
  return () => signOutHooks.delete(hook);
}

/**
 * > 0 while a credential change (email / password) is in flight. Those
 * endpoints bump the user's tokenVersion, so the old token dies the moment
 * they succeed, and a wrong current password on PATCH /auth/change-password
 * answers 401. Neither must sign the user out: the caller signs in again with
 * the new credentials (POST /auth/login, client 'app') inside the hold.
 */
let sessionHolds = 0;

/**
 * Runs `fn` without the automatic sign-out on 401. Use only around a
 * credential change and the re-sign-in that follows it.
 */
export async function holdSessionWhile<T>(fn: () => Promise<T>): Promise<T> {
  sessionHolds += 1;
  try {
    return await fn();
  } finally {
    sessionHolds -= 1;
  }
}

let hydrating: Promise<void> | null = null;
/** Guards against re-entry: a sign-out hook's request can itself 401. */
let signingOut = false;

async function clearLocal(): Promise<void> {
  // Server-side /auth/logout is deliberately not called: it bumps the
  // user's tokenVersion and would sign them out of the web portals too.
  useSession.setState({ status: 'signedOut', token: null, user: null, traderProfile: null });
  await Promise.all([
    setItem(StorageKeys.token, null),
    setItem(StorageKeys.user, null),
    setItem(StorageKeys.traderProfile, null),
  ]);
}

export const useSession = create<SessionState>()((set, get) => ({
  status: 'loading',
  token: null,
  user: null,
  traderProfile: null,

  hydrate: () => {
    if (hydrating) return hydrating;
    hydrating = (async () => {
      const [token, user, traderProfile] = await Promise.all([
        getItem(StorageKeys.token),
        getJson<User>(StorageKeys.user),
        getJson<TraderProfile>(StorageKeys.traderProfile),
      ]);
      if (!token) {
        set({ status: 'signedOut', token: null, user: null, traderProfile: null });
        return;
      }
      if (user) {
        set({ status: 'signedIn', token, user, traderProfile });
        // Fire and forget: a slow network must not hold the splash screen.
        get().refreshMe().catch(() => undefined);
        return;
      }
      // Token but no cached user (older install): we must know the role first.
      set({ token });
      try {
        await get().refreshMe();
        if (get().token) set({ status: 'signedIn' });
      } catch {
        if (get().token) set({ status: 'signedIn' });
      }
    })();
    return hydrating;
  },

  signIn: async ({ token, user, traderProfile = null }) => {
    const profile = trimProfile(traderProfile);
    set({ status: 'signedIn', token, user, traderProfile: profile });
    await Promise.all([
      setItem(StorageKeys.token, token),
      setJson(StorageKeys.user, user),
      setJson(StorageKeys.traderProfile, profile),
    ]);
  },

  signOut: async () => {
    if (signingOut) return;
    signingOut = true;
    try {
      const token = get().token;
      if (token) {
        // Hooks need the token still configured (DELETE /devices is authenticated).
        await Promise.all([...signOutHooks].map((h) => Promise.resolve(h(token)).catch(() => undefined)));
      }
      await clearLocal();
    } finally {
      signingOut = false;
    }
  },


  refreshMe: async () => {
    if (!get().token) return;
    try {
      const user = await authApi.me();
      let traderProfile = get().traderProfile;
      if (isBusiness(user)) {
        traderProfile = trimProfile(await authApi.myTraderProfile().catch(() => traderProfile));
      }
      if (!get().token) return; // signed out meanwhile
      set({ user, traderProfile });
      await Promise.all([setJson(StorageKeys.user, user), setJson(StorageKeys.traderProfile, traderProfile)]);
    } catch (err) {
      // 401 is handled by onUnauthorized below; offline keeps the cached user.
      if (!isApiError(err) || err.status !== 401) throw err;
    }
  },
}));

configureApi({
  getToken: () => useSession.getState().token,
  onTokenRenewed: (token) => {
    if (!useSession.getState().token) return; // signed out meanwhile
    useSession.setState({ token });
    void setItem(StorageKeys.token, token);
  },
  onUnauthorized: () => {
    if (sessionHolds > 0) return; // credential change in flight (holdSessionWhile)
    if (useSession.getState().token) void useSession.getState().signOut();
  },
});

/** Non-hook accessors for event handlers and API helpers. */
export const getSession = () => useSession.getState();
export const isSignedIn = () => useSession.getState().status === 'signedIn';
