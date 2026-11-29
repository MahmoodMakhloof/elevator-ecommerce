/**
 * OWNER: agent "business-factory-shared" (polish: branding, support link).
 * Working foundation version. Business accounts already exist (created by
 * Montra admins), so no name field. Email/password sign-in is not offered:
 * POST /auth/login only sets a browser cookie (see mobile/CHANGE_REQUESTS.md).
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, PhoneOtpForm, Screen, Text, useI18n } from '@montra/core';

export default function BusinessSignInScreen() {
  const { t } = useI18n();
  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {t('nav.signIn.title')}
        </Text>
        <Text variant="caption">{t('nav.signIn.subtitle')}</Text>
      </View>
      {/* The entry gate (app/index.tsx) picks trader or factory mode from the role. */}
      <PhoneOtpForm askName={false} onSignedIn={() => router.replace('/')} />
      <Card>
        <Text variant="caption">{t('nav.signIn.emailAccountHint')}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6, marginTop: 24, marginBottom: 8 },
});
