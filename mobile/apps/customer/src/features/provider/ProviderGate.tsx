/**
 * OWNER: agent "PROVIDERS". What a «خدمات» screen shows before the provider
 * can work: not verified (apply from the verification screen) or no profile yet
 * (create it). Also the moderation banners (muted / hidden / paused).
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, EmptyState, Text, useApi, useI18n, useTheme, verificationApi, type servicesApi } from '@montra/core';
import { VerificationStatus } from '../account/VerificationStatus';

export function ProviderSetup({ me }: { me: servicesApi.MyProvider }) {
  const { t } = useI18n();
  if (!me.eligible) return <VerificationGate />;
  return (
    <EmptyState
      icon="person-add-outline"
      title={t('provider.inbox.noProfileTitle')}
      message={t('provider.inbox.noProfileBody')}
      action={{ label: t('provider.inbox.createProfile'), onPress: () => router.push('/provider/edit') }}
    />
  );
}

/** Not verified yet: the application status (pending / rejected) and the way to apply. No jobs arrive before an admin approves. */
function VerificationGate() {
  const { t } = useI18n();
  const mine = useApi(() => verificationApi.myVerification(), []);
  const pending = mine.data?.latest?.status === 'PENDING';
  return (
    <View style={styles.gate}>
      {mine.data ? <VerificationStatus mine={mine.data} /> : null}
      <EmptyState
        icon="shield-outline"
        title={pending ? t('provider.inbox.pendingTitle') : t('provider.inbox.notVerifiedTitle')}
        message={pending ? t('provider.inbox.pendingBody') : t('provider.inbox.notVerifiedBody')}
        action={{
          label: pending ? t('provider.inbox.viewApplication') : t('provider.inbox.applyNow'),
          onPress: () => router.push('/settings/verification'),
          icon: 'shield-checkmark-outline',
        }}
      />
      {/* v11: applicants add proof photos per service; admins see them with the application. */}
      <Button label={t('provider.inbox.addWorks')} variant="outline" icon="images-outline" fullWidth onPress={() => router.push('/provider/works')} />
    </View>
  );
}

export function ModerationBanner({ me }: { me: servicesApi.MyProvider }) {
  const { t } = useI18n();
  const theme = useTheme();
  const p = me.profile;
  if (!p) return null;
  const msg = p.moderation.hidden ? t('provider.inbox.hidden') : p.moderation.muted ? t('provider.inbox.muted') : !p.acceptingJobs ? t('provider.inbox.paused') : null;
  if (!msg) return null;
  return (
    <View style={[styles.box, { backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warning, borderRadius: theme.radius.lg }]} accessibilityRole="alert">
      <Text variant="caption">{msg}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { padding: 12, borderWidth: 1 }, gate: { gap: 12 } });
