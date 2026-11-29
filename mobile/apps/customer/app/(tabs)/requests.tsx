/**
 * OWNER: agent "customer-market" — My open-market requests list (status, offers count, best price).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { ComingSoon, Screen, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function TabsRequestsScreen() {
  const signedIn = useSession((st) => st.status === 'signedIn');
  return (
    <Screen padded={false}>
      {signedIn ? <ComingSoon /> : <SignInPrompt />}
    </Screen>
  );
}
