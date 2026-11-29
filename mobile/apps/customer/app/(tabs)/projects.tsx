/**
 * OWNER: agent "customer-projects" — Projects tab: my projects, quotes, Cabin Studio, cabin orders, services, assistant entries.
 * Stub from the foundation: replace the body, keep the default export.
 */

import { ComingSoon, Screen, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function TabsProjectsScreen() {
  const signedIn = useSession((st) => st.status === 'signedIn');
  return (
    <Screen padded={false}>
      {signedIn ? <ComingSoon /> : <SignInPrompt />}
    </Screen>
  );
}
