/**
 * OWNER: agent "customer-market" — Account tab: profile, verification, language, country, notifications, support/WhatsApp, sign out (guest: sign-in + language).
 * Stub from the foundation: replace the body, keep the default export.
 */

import { ComingSoon, Screen, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function TabsAccountScreen() {
  const signedIn = useSession((st) => st.status === 'signedIn');
  return (
    <Screen padded={false}>
      {signedIn ? <ComingSoon /> : <SignInPrompt />}
    </Screen>
  );
}
