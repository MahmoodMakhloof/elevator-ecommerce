/**
 * OWNER: agent "PROVIDERS". My provider profile as customers see it, my
 * numbers (GET /provider/stats), plan, and links to edit / reviews / subscription.
 */

import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import {
  Avatar,
  Badge,
  Button,
  ErrorState,
  Icon,
  ListItem,
  DetailSkeleton, Screen,
  Stars,
  Text,
  formatDate,
  localizedName,
  servicesApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { ModerationBanner, ProviderSetup } from '../../src/features/provider/ProviderGate';
import { TrustBadges } from '../../src/features/services/ContractKit';
import { signedInOnly } from '../../src/components/signedInOnly';

function ProviderProfileTab() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const me = useApi((signal) => servicesApi.myProvider(signal), []);
  const stats = useApi((signal) => servicesApi.providerStats(signal), [me.data?.profile?.id], { enabled: !!me.data?.profile });
  const refreshMe = me.refresh;
  useFocusEffect(
    useCallback(() => {
      void refreshMe();
    }, [refreshMe]),
  );

  if (me.loading && !me.data) return <DetailSkeleton />;
  if (me.error || !me.data) return <ErrorState error={me.error} onRetry={me.reload} />;
  const p = me.data.profile;
  if (!p) {
    return (
      <Screen>
        <ProviderSetup me={me.data} />
      </Screen>
    );
  }
  const plan = me.data.plan;
  const s = stats.data;

  return (
    <Screen scroll refreshing={me.refreshing} onRefresh={me.refresh}>
      <Stack.Screen options={{ title: t('provider.screens.profile') }} />
      <View style={styles.gap}>
        <ModerationBanner me={me.data} />
        <TrustBadges trust={me.data.profile?.trust} full />
        <View style={styles.head}>
          <Avatar name={p.displayName} uri={p.logo} size={64} />
          <View style={styles.flex}>
            <Text variant="heading">{p.displayName}</Text>
            <View style={styles.row}>
              <Icon name="shield-checkmark" size={14} color={theme.colors.success} />
              <Text variant="small" tone="success">
                {t(`provider.kind.${p.kind}`)} · {t('provider.profile.verified')}
              </Text>
            </View>
            {p.ratingCount ? <Stars rating={p.rating} size={14} /> : null}
          </View>
        </View>
        <View style={styles.wrap}>
          {p.categories.map((c) => (
            <Badge key={c.id} label={localizedName(c, locale)} tone="primary" />
          ))}
        </View>
        <Text variant="small" tone="muted">
          {p.coversWholeCountry ? localizedName(p.country, locale) : p.regions.map((r) => localizedName(r, locale)).join(' · ')}
        </Text>
        {s ? (
          <View style={styles.wrap}>
            {[
              { label: t('provider.stats.received'), value: String(s.jobsReceived) },
              { label: t('provider.stats.offers'), value: String(s.offersSent) },
              { label: t('provider.stats.response'), value: s.responseRate == null ? '—' : `${s.responseRate}%` },
              { label: t('provider.stats.contacted'), value: String(s.contacted) },
            ].map((x) => (
              <View key={x.label} style={[styles.stat, { backgroundColor: theme.colors.muted, borderRadius: theme.radius.md }]}>
                <Text variant="small" numberOfLines={1}>
                  {x.label}
                </Text>
                <Text variant="bodyStrong">{x.value}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={[styles.box, { backgroundColor: theme.colors.muted, borderRadius: theme.radius.lg }]}>
          <Text variant="label">{t('provider.profile.plan')}</Text>
          <Text>
            {plan?.tier === 'EXEMPT'
              ? t('provider.profile.planExempt')
              : plan?.tier === 'SUBSCRIBED' && p.subscribedUntil
                ? t('provider.profile.planSubscriber', { date: formatDate(p.subscribedUntil, locale) })
                : plan?.limited
                  ? t('provider.quota.remaining', { count: plan.remaining ?? 0 })
                  : t('provider.profile.planOpen')}
          </Text>
        </View>
        <Button label={t('provider.profile.edit')} icon="create-outline" onPress={() => router.push('/provider/edit')} />
        <ListItem leading="star-outline" title={t('provider.profile.reviews')} chevron onPress={() => router.push('/provider/reviews')} />
        <ListItem leading="card-outline" title={t('provider.profile.subscription')} chevron onPress={() => router.push('/provider/subscription')} />
      </View>
    </Screen>
  );
}

export default signedInOnly('provider.screens.profile', ProviderProfileTab);

const styles = StyleSheet.create({
  gap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flex: { flex: 1, gap: 4 },
  stat: { flexGrow: 1, flexBasis: '45%', padding: 8 },
  box: { padding: 12, gap: 4 },
});
