/**
 * Verify my email (security audit 2026-12-07): the account banner opens it.
 * Uses the same form as the email sign-up step; goes back once verified.
 */

import { Stack, router } from 'expo-router';
import { Screen, useI18n } from '@montra/core';
import { VerifyEmailForm } from '../../src/features/account/VerifyEmailForm';

export default function VerifyEmailScreen() {
  const { t } = useI18n();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/account'));
  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('onboarding.email.verifyTitle') }} />
      <VerifyEmailForm onDone={back} />
    </Screen>
  );
}
