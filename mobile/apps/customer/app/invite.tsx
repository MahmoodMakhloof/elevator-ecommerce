/**
 * «هات زميلك» (growth item 4): the user's invite code, WhatsApp share and invited friends.
 * The card itself lives in @montra/core (InviteCard) and is shared with the business app.
 */
import { Stack } from 'expo-router';
import { InviteCard, Screen, useI18n, useSession } from '@montra/core';
import { SignInPrompt } from '../src/components/SignInPrompt';

export default function InviteScreen() {
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  return (
    <Screen scroll padded={signedIn}>
      <Stack.Screen options={{ title: t('common.referral.title') }} />
      {signedIn ? <InviteCard /> : <SignInPrompt context="invite" />}
    </Screen>
  );
}
