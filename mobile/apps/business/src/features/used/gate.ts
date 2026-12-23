/**
 * OWNER: agent "USED-MARKET". Business app: every account is signed in, so
 * actions never need a sign-in step (the customer app's gate.ts asks guests).
 */
import { router, type Href } from 'expo-router';

export function useUsedGate(): () => boolean {
  return () => true;
}

export function useUsedGo(): (href: Href) => void {
  return (href) => router.push(href);
}
