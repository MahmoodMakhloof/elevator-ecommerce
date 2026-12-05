/**
 * A-Status «حالة التوثيق» (end of the onboarding for technicians/companies, after
 * «أرسل للمراجعة»): the review floors, and the one thing to do meanwhile —
 * «صوّر واطلب سعرًا» (requests get the PRO tag automatically once verified).
 * Params: `returnTo`, `from`.
 */

import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, DetailSkeleton, ErrorState, Text, elevation, useApi, useI18n, useSession, useTheme, verificationApi } from '@montra/core';
import { VerificationStatus } from '../../src/features/account/VerificationStatus';
import { finish, type FlowParams } from '../../src/features/onboarding/flow';
import { OnboardingLayout } from '../../src/features/onboarding/OnboardingLayout';

export default function OnboardingStatusScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const params = useLocalSearchParams<{ returnTo?: string; from?: string }>();
  const flow: FlowParams = { returnTo: params.returnTo, from: params.from };
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, reload } = useApi(() => verificationApi.myVerification(), [], { enabled: signedIn });

  return (
    <OnboardingLayout onBack={() => finish(flow)} backIcon="close" title={t('onboarding.status.title')}>
      {loading ? <DetailSkeleton blocks={2} /> : error || !data ? <ErrorState error={error} onRetry={() => void reload()} /> : <VerificationStatus mine={data} />}
      <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        <Text variant="bodyStrong">{t('onboarding.status.startTitle')}</Text>
        <Text variant="small" tone="muted">
          {t('onboarding.status.startBody')}
        </Text>
        <Button label={t('onboarding.status.start')} icon="camera-outline" fullWidth onPress={() => finish(flow, '/request/new?mode=camera')} />
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
});
