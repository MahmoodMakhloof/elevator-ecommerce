/**
 * OWNER: foundation. Shown to signed-in users whose role has no business mode (e.g. CUSTOMER),
 * and, signed out, after a phone sign-in the API refused with NO_BUSINESS_ACCESS
 * (`kind=provider|customer`, from the business sign-in screen).
 * v10: the customer copy matches the backend's auth.business.noAccess message and
 * offers «انضم إلى مونترا» (the supplier application) first.
 */

import { Linking } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, config, EmptyState, isServiceProvider, Screen, useI18n, useSession } from '@montra/core';
import { MODE_HOME, SIGN_IN_ROUTE, useBusinessMode } from '../src/lib/mode';

async function openCustomerApp(path = '') {
  try {
    // montra:// is the customer app's scheme; app routes work as paths (/provider = «حسابي كمقدّم خدمة»).
    await Linking.openURL(`montra://${path}`);
  } catch {
    // Not installed: the website offers the store links.
    await Linking.openURL(config.webUrl).catch(() => undefined);
  }
}

export default function UnsupportedRoleScreen() {
  const { t } = useI18n();
  const signOut = useSession((s) => s.signOut);
  const mode = useBusinessMode();
  const user = useSession((s) => s.user);
  const status = useSession((s) => s.status);
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  // «خدمات» moved to the customer app: verified technicians/companies are told where their account lives now.
  const provider = kind === 'provider' || isServiceProvider(user);

  if (mode && mode !== 'unsupported') return <Redirect href={MODE_HOME[mode]} />;

  return (
    <Screen edges={['top', 'bottom']}>
      <EmptyState
        icon="storefront-outline"
        title={provider ? t('nav.unsupported.providerTitle') : t('nav.unsupported.title')}
        message={provider ? t('nav.unsupported.providerMessage') : t('nav.unsupported.message')}
        action={
          provider
            ? { label: t('nav.unsupported.openProviderArea'), onPress: () => void openCustomerApp('provider'), icon: 'open-outline' }
            : {
                label: t('nav.unsupported.join'),
                icon: 'storefront-outline',
                onPress: async () => {
                  // The join form is in the signed-out (auth) group.
                  if (status === 'signedIn') await signOut();
                  router.replace('/(auth)/join');
                },
              }
        }
      />
      {!provider ? <Button label={t('nav.unsupported.openCustomerApp')} variant="outline" icon="open-outline" onPress={() => void openCustomerApp()} /> : null}
      <Button
        label={t('nav.unsupported.useAnotherAccount')}
        variant="ghost"
        onPress={async () => {
          if (status === 'signedIn') await signOut();
          router.replace(SIGN_IN_ROUTE);
        }}
      />
    </Screen>
  );
}
