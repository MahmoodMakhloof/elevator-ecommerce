/**
 * OWNER: agent "PROVIDERS". What a «خدمات» screen shows before the provider
 * can work: not verified (apply from the verification screen) or no profile yet
 * (create it). Also the moderation banners (muted / hidden / paused).
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, EmptyState, Text, useI18n, useTheme, type servicesApi } from '@montra/core';
import { VerifyCard } from '../account/VerifyCard';
import { useProStatus } from '../account/useProStatus';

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

/**
 * Not verified yet: no jobs arrive before an admin approves. A technician or a company gets its
 * VerifyCard (apply, under review, turned down) and may add photos of past work meanwhile, which
 * admins see with the application (v11); a customer account gets the way to apply.
 */
function VerificationGate() {
  const { t } = useI18n();
  const pro = useProStatus();
  if (!pro.role) {
    return (
      <EmptyState
        icon="shield-outline"
        title={t('provider.inbox.notVerifiedTitle')}
        message={t('provider.inbox.notVerifiedBody')}
        action={{ label: t('provider.inbox.applyNow'), onPress: () => router.push('/settings/verification'), icon: 'shield-checkmark-outline' }}
      />
    );
  }
  return (
    <View style={styles.gate}>
      <VerifyCard pro={pro} />
      {pro.ready && pro.state !== 'pending' ? (
        <Button label={t('provider.inbox.addWorks')} variant="actionOutline" icon="images-outline" fullWidth onPress={() => router.push('/provider/works')} />
      ) : null}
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
