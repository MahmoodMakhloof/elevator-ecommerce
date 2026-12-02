/**
 * OWNER: agent "business-factory-shared" — Link (or change) the WhatsApp sign-in phone.
 * Reached from settings and right after an email/password sign-in, so the
 * trader can use the passwordless phone sign-in next time.
 */

import { router, Stack } from 'expo-router';
import { formatPhone, Screen, Text, toast, useI18n, useSession } from '@montra/core';
import { PhoneLinkForm } from '../../src/features/shared/PhoneLinkForm';

export default function LinkPhoneScreen() {
  const { t } = useI18n();
  const current = useSession((s) => s.user?.loginPhone ?? null);
  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('shared.screens.linkPhone') }} />
      <Text variant="body">{t('shared.linkPhone.intro')}</Text>
      {current ? <Text variant="caption">{t('shared.linkPhone.current', { phone: formatPhone(current) })}</Text> : null}
      <PhoneLinkForm
        onLinked={(phone) => {
          toast.success(t('shared.linkPhone.linked', { phone: formatPhone(phone) }));
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
    </Screen>
  );
}
