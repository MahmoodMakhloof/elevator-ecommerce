/**
 * OWNER: agent "PROVIDERS". What a «خدمات» screen shows before the provider
 * can work: not verified (apply in the customer app) or no profile yet
 * (create it). Also the moderation banners (muted / hidden / paused).
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { EmptyState, Text, useI18n, useTheme, type servicesApi } from '@montra/core';

export function ProviderSetup({ me }: { me: servicesApi.MyProvider }) {
  const { t } = useI18n();
  if (!me.eligible) {
    return <EmptyState icon="shield-outline" title={t('provider.inbox.notVerifiedTitle')} message={t('provider.inbox.notVerifiedBody')} />;
  }
  return (
    <EmptyState
      icon="person-add-outline"
      title={t('provider.inbox.noProfileTitle')}
      message={t('provider.inbox.noProfileBody')}
      action={{ label: t('provider.inbox.createProfile'), onPress: () => router.push('/provider/edit') }}
    />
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

const styles = StyleSheet.create({ box: { padding: 12, borderWidth: 1 } });
