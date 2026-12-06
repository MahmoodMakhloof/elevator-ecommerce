/**
 * OWNER: agent "business-factory-shared" — Business sign-in.
 *
 * Primary: phone + WhatsApp code (core PhoneOtpForm with audience="business", so an
 * unknown number gets a clear "no business account" message instead of silently
 * creating a customer account). Secondary: email + password for accounts with no
 * verified phone yet (authApi.login, client:'app'); right after it we offer to link
 * a phone so next time is passwordless. Business accounts are created after a join
 * application on the storefront (`/join`), so a link to it is always visible.
 * The entry gate (app/index.tsx) then picks trader or factory mode from the role.
 * One primary button per screen (premium ق١): the method switch is a ghost button
 * and the join CTA an outline one, so only the form's own submit is filled.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Divider, PhoneOtpForm, Screen, Text, useI18n, useSession } from '@montra/core';
import { confirmAction } from '../../src/features/shared/confirm';
import { EmailSignInForm, type PasswordSession } from '../../src/features/shared/EmailSignInForm';
import { LegalLinks } from '../../src/features/account/LegalLinks';

type Method = 'phone' | 'email';

export default function BusinessSignInScreen() {
  const { t } = useI18n();
  const [method, setMethod] = useState<Method>('phone');

  const signIn = useSession((s) => s.signIn);

  // Ask before storing the session: once signed in, the (auth) layout redirects away.
  const afterPassword = async (session: PasswordSession) => {
    const link =
      !session.user.loginPhone &&
      (await confirmAction({
        title: t('shared.signIn.linkPhoneTitle'),
        message: t('shared.signIn.linkPhoneBody'),
        confirmLabel: t('shared.signIn.linkPhoneNow'),
        cancelLabel: t('shared.signIn.later'),
      }));
    await signIn({ token: session.token, user: session.user, traderProfile: session.traderProfile });
    // link-phone falls back to "/" when there is nothing to go back to.
    router.replace(link ? '/account/link-phone' : '/');
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {t('shared.signIn.title')}
        </Text>
        <Text variant="caption">{t('shared.signIn.subtitle')}</Text>
      </View>

      {method === 'phone' ? (
        <PhoneOtpForm
          askName={false}
          audience="business"
          noAccountMessage={t('shared.signIn.noAccount')}
          onSignedIn={() => router.replace('/')}
          // An account with no business access (403 NO_BUSINESS_ACCESS) gets the same friendly
          // screens as before: providers → "your account is in the Montra app", customers →
          // "this app is for businesses".
          onNoBusinessAccess={(kind) =>
            router.push({ pathname: '/unsupported', params: { kind: kind === 'PROVIDER' ? 'provider' : 'customer' } })
          }
        />
      ) : (
        <EmailSignInForm onAuthenticated={afterPassword} />
      )}

      <Divider />
      <Button
        label={method === 'phone' ? t('shared.signIn.useEmail') : t('shared.signIn.usePhone')}
        icon={method === 'phone' ? 'mail-outline' : 'logo-whatsapp'}
        variant="ghost"
        onPress={() => setMethod(method === 'phone' ? 'email' : 'phone')}
        fullWidth
      />

      <Card style={styles.card}>
        <Text variant="bodyStrong">{t('shared.signIn.noAccountTitle')}</Text>
        <Text variant="caption">{t('shared.signIn.noAccountHint')}</Text>
        {/* In-app join form (ACCOUNT): phone proven by OTP, then «تحت المراجعة». */}
        <Button
          label={t('shared.join.cta')}
          accessibilityLabel={t('shared.join.cta')}
          icon="storefront-outline"
          variant="outline"
          onPress={() => router.push('/(auth)/join')}
        />
      </Card>

      <LegalLinks withDeletion />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6, marginTop: 24, marginBottom: 8 },
  card: { gap: 6 },
});
