/**
 * OWNER: agent "customer-market" — Technician/company verification: status, required documents, upload, submit.
 * Opened from push 'verification' too (after an admin review), so the
 * status card is always first.
 */

import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import {
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Text,
  isCustomer,
  useApi,
  useI18n,
  useSession,
  verificationApi,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { VerificationForm } from '../../src/features/account/VerificationForm';
import { VerificationStatus } from '../../src/features/account/VerificationStatus';

export default function SettingsVerificationScreen() {
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const user = useSession((s) => s.user);
  const customer = isCustomer(user);
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => verificationApi.myVerification(), [], {
    enabled: signedIn && customer,
  });

  const header = <Stack.Screen options={{ title: t('market.screens.verification') }} />;

  if (!signedIn) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt title={t('market.verification.signIn')} message={t('market.verification.intro')} />
      </Screen>
    );
  }
  if (!customer) {
    return (
      <Screen padded={false}>
        {header}
        <EmptyState icon="shield-outline" title={t('market.verification.customersOnly')} />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <Loading />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={() => void reload()} />
      </Screen>
    );
  }

  const pending = data.latest?.status === 'PENDING';
  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {header}
      <View style={styles.intro}>
        <Text variant="heading" accessibilityRole="header">
          {t('market.verification.title')}
        </Text>
        <Text variant="caption">{t('market.verification.intro')}</Text>
      </View>
      <VerificationStatus mine={data} />
      {/* One application at a time; a verified user may re-apply (e.g. technician → company). */}
      {!pending ? (
        <VerificationForm
          mine={data}
          defaultCountry={user?.countryCode ?? null}
          onSubmitted={() => {
            void refresh();
            void useSession.getState().refreshMe().catch(() => undefined);
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 4 },
});
