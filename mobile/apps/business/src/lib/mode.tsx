/**
 * OWNER: foundation. Which mode (trader / factory) the signed-in user gets,
 * and the guard each tab group uses so a deep link can never open the wrong
 * mode or a signed-out screen.
 */

import { Redirect, type Href } from 'expo-router';
import { businessModeFor, useSession, type BusinessMode } from '@montra/core';

export const SIGN_IN_ROUTE = '/(auth)/sign-in' as Href;

/** First screen of each mode. Use group-qualified paths: /finance exists in both groups. */
export const MODE_HOME: Record<BusinessMode, Href> = {
  trader: '/(trader)/market' as Href,
  factory: '/(factory)/cabin-orders' as Href,
  // PROVIDERS: verified technicians/companies («خدمات»), no TraderProfile needed.
  provider: '/(provider)/jobs' as Href,
  unsupported: '/unsupported' as Href,
};

export function useBusinessMode(): BusinessMode | null {
  const user = useSession((s) => s.user);
  return user ? businessModeFor(user) : null;
}

/** Returns a <Redirect/> when the current user must not be in `mode`, else null. */
export function useModeGuard(mode: Exclude<BusinessMode, 'unsupported'>) {
  const status = useSession((s) => s.status);
  const current = useBusinessMode();
  if (status === 'loading') return null;
  if (status === 'signedOut') return <Redirect href={SIGN_IN_ROUTE} />;
  if (current && current !== mode) return <Redirect href={MODE_HOME[current]} />;
  return null;
}
