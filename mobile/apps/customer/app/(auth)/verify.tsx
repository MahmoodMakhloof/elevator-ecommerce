/**
 * A-Verify «وثّق حسابك واحصل على أسعار المحترفين» (onboarding step 4, technicians
 * and companies): one ink PRO card (the hero), the documents the user's country
 * asks for (geo proDocs), privacy line, «أرسل للمراجعة». «لاحقًا» finishes the
 * onboarding; the same form stays reachable from Account → التوثيق.
 * Params: `returnTo`, `from`, `role` (TECHNICIAN | COMPANY).
 */

import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  Badge,
  Button,
  DetailSkeleton,
  ErrorState,
  Text,
  isCustomer,
  useApi,
  useI18n,
  useSession,
  useTheme,
  verificationApi,
  type MyVerification,
  type ProType,
  useMarketCopy,
} from '@montra/core';
import { useVerificationForm, VerificationFields } from '../../src/features/account/VerificationForm';
import { finish, goStep, type FlowParams } from '../../src/features/onboarding/flow';
import { OnboardingLayout } from '../../src/features/onboarding/OnboardingLayout';
import { isProRole, parseRole, useAppRole } from '../../src/features/onboarding/role';
import { useHardwareBack } from '../../src/features/onboarding/useHardwareBack';

export default function OnboardingVerifyScreen() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ returnTo?: string; from?: string; role?: string }>();
  const flow: FlowParams = { returnTo: params.returnTo, from: params.from };
  const chosen = parseRole(params.role) ?? useAppRole.getState().chosen;
  const role: ProType = isProRole(chosen) ? chosen : 'TECHNICIAN';
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, reload } = useApi(() => verificationApi.myVerification(), [], { enabled: signedIn && isCustomer(user) });

  // Nothing to verify here (signed out, not a customer account, or already sent): move on.
  useEffect(() => {
    if (!signedIn || (user && !isCustomer(user))) finish(flow);
    else if (data?.latest?.status === 'PENDING') goStep('status', flow, role);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, user, data?.latest?.status]);

  // Android back = «لاحقًا» (the name is saved by now; verification stays in Account → التوثيق).
  useHardwareBack(() => {
    finish(flow);
    return true;
  });

  const later = (
    <Pressable onPress={() => finish(flow)} accessibilityRole="button" style={styles.later}>
      <Text variant="label" tone="link">
        {t('onboarding.verify.later')}
      </Text>
    </Pressable>
  );

  if (loading || !data) {
    return (
      <OnboardingLayout headerEnd={later} step={{ n: 4, total: 4 }}>
        {error ? <ErrorState error={error} onRetry={() => void reload()} /> : <DetailSkeleton blocks={3} />}
      </OnboardingLayout>
    );
  }
  return <VerifyForm mine={data} role={role} flow={flow} later={later} defaultCountry={user?.countryCode ?? null} />;
}

function VerifyForm({
  mine,
  role,
  flow,
  later,
  defaultCountry,
}: {
  mine: MyVerification;
  role: ProType;
  flow: FlowParams;
  later: ReactNode;
  defaultCountry: string | null;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const form = useVerificationForm(mine, defaultCountry, role);

  const send = async () => {
    if (await form.submit()) {
      void useSession.getState().refreshMe().catch(() => undefined);
      goStep('status', flow, role);
    }
  };

  return (
    <OnboardingLayout
      headerEnd={later}
      step={{ n: 4, total: 4 }}
      footer={
        <Button label={t('onboarding.verify.submit')} size="lg" fullWidth loading={form.submitting} disabled={!form.canSubmit} onPress={() => void send()} />
      }
    >
      <View style={[styles.hero, { backgroundColor: c.ink, borderRadius: theme.radius.xl }]}>
        <Badge label={t('onboarding.pro')} tone="onInk" style={styles.pro} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" style={{ color: c.onInk, fontSize: 16 }} accessibilityRole="header">
            {t(`onboarding.verify.title${role}`)}
          </Text>
          <Text variant="small" style={{ color: c.onInkMuted }}>
            {mt('onboarding.verify.body')}
          </Text>
        </View>
      </View>
      <VerificationFields form={form} showType={false} showNote={false} />
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  later: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  pro: { paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'center' },
});
