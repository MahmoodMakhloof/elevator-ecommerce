/**
 * OWNER: agent "USED-MARKET". Customer app: guests browse the used market;
 * an action (contact, save, post) asks for sign-in first.
 * The business app has its own gate.ts (always signed in).
 */
import { router, type Href } from 'expo-router';
import { hrefToPath, useRequireAuth } from '../../lib/auth';

export function useUsedGate(): () => boolean {
  const requireAuth = useRequireAuth();
  return () => requireAuth();
}

/** Opens a private screen of the used market; a guest signs in first and then lands on it. */
export function useUsedGo(): (href: Href) => void {
  const requireAuth = useRequireAuth();
  return (href) => {
    if (requireAuth(hrefToPath(href))) router.push(href);
  };
}
