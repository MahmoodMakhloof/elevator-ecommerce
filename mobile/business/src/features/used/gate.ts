/**
 * OWNER: agent "USED-MARKET". Business app: every account is signed in, so
 * actions never need a sign-in step (the customer app's gate.ts asks guests).
 */
export function useUsedGate(): () => boolean {
  return () => true;
}
