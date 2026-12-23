/**
 * OWNER: agent "customer-market" — Technician/company verification: status, required documents, upload, submit.
 * Opened from push 'verification' too (after an admin review), so the
 * status card is always first.
 */

import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import {
  Badge,
  Button,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  Screen,
  Text,
  elevation,
  useTheme,
  isCustomer,
  useApi,
  useI18n,
  useSession,
  verificationApi,
  useMarketCopy,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { VerificationForm } from '../../src/features/account/VerificationForm';
import { VerificationStatus } from '../../src/features/account/VerificationStatus';
import { effectiveRole, isProRole } from '../../src/features/onboarding/role';

export default function SettingsVerificationScreen() {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const theme = useTheme();
  const c = theme.colors;
  const signedIn = useSession((s) => s.status === 'signedIn');
  const user = useSession((s) => s.user);
  const customer = isCustomer(user);
  // Verified already: the form (another type, new documents) opens on request.
  const [again, setAgain] = useState(false);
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
        <DetailSkeleton blocks={3} />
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
  const role = effectiveRole(user);
  // A verified technician who now says «شركة» came to apply as one: the form is what they need.
  const asVerified = !isProRole(role) || role === data.proType;
  const settled = !!data.proType && asVerified && !pending && data.latest?.status !== 'REJECTED' && !again;
  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {header}
      {!data.proType && !pending ? (
        // A-Verify hero: the one ink surface of the screen.
        <View style={[styles.hero, { backgroundColor: c.ink, borderRadius: theme.radius.xl }]}>
          <Badge label={t('onboarding.pro')} tone="onInk" style={styles.pro} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" style={{ color: c.onInk, fontSize: 16 }} accessibilityRole="header">
              {t('market.verification.title')}
            </Text>
            <Text variant="small" style={{ color: c.onInkMuted }}>
              {mt('onboarding.verify.body')}
            </Text>
          </View>
        </View>
      ) : null}
      <VerificationStatus mine={data} />
      {pending ? (
        <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
          <Text variant="bodyStrong">{t('onboarding.status.startTitle')}</Text>
          <Text variant="small" tone="muted">
            {t('onboarding.status.startBody')}
          </Text>
          <Button label={t('onboarding.status.start')} icon="camera-outline" fullWidth onPress={() => router.push({ pathname: '/request/new', params: { mode: 'camera' } })} />
        </View>
      ) : settled ? (
        <View style={styles.actions}>
          <Button label={t('market.verification.toJobs')} fullWidth onPress={() => router.push('/provider')} />
          <Button label={t('market.verification.again')} variant="actionOutline" fullWidth onPress={() => setAgain(true)} />
        </View>
      ) : (
        // One application at a time; a verified user may re-apply (e.g. technician → company).
        <VerificationForm
          mine={data}
          defaultCountry={user?.countryCode ?? null}
          startType={isProRole(role) ? role : undefined}
          onSubmitted={() => {
            void refresh();
            void useSession.getState().refreshMe().catch(() => undefined);
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  pro: { paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'center' },
  card: { padding: 16, gap: 12 },
  actions: { gap: 12 },
});
