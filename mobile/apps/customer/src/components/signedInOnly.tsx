/**
 * Wraps a screen that only makes sense with an account: a guest (a deep link, a push after signing
 * out) sees the sign-in prompt under the screen's own title, and none of its private calls run.
 *
 *   export default signedInOnly('provider.screens.earnings', ProviderEarningsScreen);
 */

import type { ComponentType } from 'react';
import { Screen, useI18n, useSession } from '@montra/core';
import { GuestGate } from './GuestGate';

export function signedInOnly(titleKey: string, Page: ComponentType): ComponentType {
  return function SignedInOnly() {
    const { t } = useI18n();
    const signedIn = useSession((s) => s.status === 'signedIn');
    if (signedIn) return <Page />;
    return (
      <Screen>
        <GuestGate title={t(titleKey)} />
      </Screen>
    );
  };
}
