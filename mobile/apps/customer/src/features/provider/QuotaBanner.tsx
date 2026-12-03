/** OWNER: agent "PROVIDERS". Monthly free answers left (SUBSCRIPTION / BOOKING phases, free tier only). */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Text, relativeTime, useI18n, useTheme, type servicesApi } from '@montra/core';

export function QuotaBanner({ plan }: { plan: servicesApi.QuotaView | null }) {
  const { t } = useI18n();
  const theme = useTheme();
  if (!plan?.limited) return null;
  const left = plan.remaining ?? 0;
  return (
    <View style={[styles.box, { backgroundColor: left ? theme.colors.muted : theme.colors.warningSoft, borderRadius: theme.radius.lg }]}>
      <Text variant="bodyStrong">{t('provider.quota.remaining', { count: left })}</Text>
      {plan.resetsAt ? (
        <Text variant="small" tone="muted">
          {t('provider.quota.resets', { time: relativeTime(plan.resetsAt, t) })}
        </Text>
      ) : null}
      <Button label={t('provider.quota.subscribe')} size="sm" variant="electric" onPress={() => router.push('/provider/subscription')} style={styles.cta} />
    </View>
  );
}

const styles = StyleSheet.create({ box: { padding: 12, gap: 6 }, cta: { alignSelf: 'flex-start' } });
