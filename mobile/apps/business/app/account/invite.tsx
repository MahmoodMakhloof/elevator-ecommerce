/**
 * «هات زميلك» (growth item 4) for traders: invite colleagues with your own code.
 * Same card as the customer app (InviteCard in @montra/core).
 */
import { Stack } from 'expo-router';
import { InviteCard, Screen, useI18n } from '@montra/core';

export default function TraderInviteScreen() {
  const { t } = useI18n();
  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('common.referral.title') }} />
      <InviteCard />
    </Screen>
  );
}
