/**
 * OWNER: agent "customer-market" (sign-in polish: branding, illustration).
 * Working foundation version: phone + WhatsApp code via core's PhoneOtpForm.
 * Params: `returnTo` — where to go after signing in when there is no screen to go back to.
 */

import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, PhoneOtpForm, Screen, Text, toast, useI18n } from '@montra/core';
import { finishSignIn } from '../../src/lib/auth';

export default function SignInScreen() {
  const { t } = useI18n();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.closeRow}>
        <Button
          label={t('common.close')}
          variant="ghost"
          size="sm"
          icon="close"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </View>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {t('common.auth.title')}
        </Text>
        <Text variant="caption">{t('common.auth.subtitle')}</Text>
      </View>
      <PhoneOtpForm
        askName
        onSignedIn={(session) => {
          if (session.isNewUser && session.user.name) toast.success(t('common.auth.welcome', { name: session.user.name }));
          finishSignIn(returnTo);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  closeRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  header: { gap: 6, marginBottom: 8 },
});
