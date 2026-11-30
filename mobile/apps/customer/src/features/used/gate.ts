/**
 * OWNER: agent "USED-MARKET". Customer app: guests browse the used market;
 * an action (contact, save, post) asks for sign-in first.
 * The business app has its own gate.ts (always signed in).
 */
import { useRequireAuth } from '../../lib/auth';

export function useUsedGate(): () => boolean {
  const requireAuth = useRequireAuth();
  return () => requireAuth();
}
