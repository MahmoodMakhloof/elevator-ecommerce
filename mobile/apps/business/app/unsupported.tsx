/** OWNER: foundation. Shown to signed-in users whose role has no business mode (e.g. CUSTOMER). */

import { Linking } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Button, config, EmptyState, Screen, useI18n, useSession } from '@montra/core';
import { MODE_HOME, SIGN_IN_ROUTE, useBusinessMode } from '../src/lib/mode';

async function openCustomerApp() {
  try {
    await Linking.openURL('montra://');
  } catch {
    // Not installed: the website offers the store links.
    await Linking.openURL(config.webUrl).catch(() => undefined);
  }
}

export default function UnsupportedRoleScreen() {
  const { t } = useI18n();
  const signOut = useSession((s) => s.signOut);
  const mode = useBusinessMode();

  if (mode && mode !== 'unsupported') return <Redirect href={MODE_HOME[mode]} />;

  return (
    <Screen edges={['top', 'bottom']}>
      <EmptyState
        icon="storefront-outline"
        title={t('nav.unsupported.title')}
        message={t('nav.unsupported.message')}
        action={{ label: t('nav.unsupported.openCustomerApp'), onPress: () => void openCustomerApp(), icon: 'open-outline' }}
      />
      <Button
        label={t('nav.unsupported.useAnotherAccount')}
        variant="ghost"
        onPress={async () => {
          await signOut();
          router.replace(SIGN_IN_ROUTE);
        }}
      />
    </Screen>
  );
}
