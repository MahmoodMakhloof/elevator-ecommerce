/**
 * «أرباحي»: the technician's instant jobs in a date range (GET /provider/earnings):
 * collected, Montra's commission (projected until the job settles) and what he
 * keeps, plus the open dues with a link to pay them. Customers never see this.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Card, Divider, DetailSkeleton, ErrorState, Input, ListItem, Screen, Text, formatMoney, servicesApi, useApi, useI18n } from '@montra/core';
import { DuesBanner } from '../../src/features/provider/DuesBanner';
import { signedInOnly } from '../../src/components/signedInOnly';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function ProviderEarningsScreen() {
  const { t, locale } = useI18n();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = { from: ISO_DAY.test(from) ? from : undefined, to: ISO_DAY.test(to) ? to : undefined };
  const { data, error, loading, reload } = useApi((signal) => servicesApi.providerEarnings(q, signal), [q.from, q.to]);

  if (loading && !data) return <Screen padded={false}><DetailSkeleton blocks={3} /></Screen>;
  if (error || !data) return <Screen padded={false}><ErrorState error={error} onRetry={reload} /></Screen>;

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('provider.screens.earnings') }} />
      <View style={styles.gap}>
        <Text variant="title" accessibilityRole="header">{t('services.instant.provider.earnings.title')}</Text>
        <DuesBanner dues={data.dues} />
        <Input label={t('services.instant.provider.earnings.from')} value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" ltr />
        <Input label={t('services.instant.provider.earnings.to')} value={to} onChangeText={setTo} keyboardType="numbers-and-punctuation" ltr />
        {data.summary.length === 0 ? <Text tone="muted">{t('services.instant.provider.earnings.empty')}</Text> : null}
        {data.summary.map((s) => (
          <Card key={s.currency} style={styles.gap}>
            <Row label={t('services.instant.provider.earnings.jobs')} value={String(s.jobs)} />
            <Row label={t('services.instant.provider.earnings.collected')} value={formatMoney(s.gross, s.currency, 2, locale)} />
            <Row label={t('services.instant.provider.earnings.commission')} value={formatMoney(s.commission, s.currency, 2, locale)} />
            <Row label={t('services.instant.provider.earnings.net')} value={formatMoney(s.net, s.currency, 2, locale)} strong />
          </Card>
        ))}
        {data.items.length > 0 ? (
          <Card padded={false}>
            {data.items.map((i, n) => (
              <View key={i.jobId}>
                {n > 0 ? <Divider /> : null}
                <ListItem
                  title={i.title}
                  subtitle={`${t(`services.instant.provider.earnings.${i.state}`)}${i.commission > 0 ? ` · ${t('services.instant.provider.earnings.fee', { amount: formatMoney(i.commission, i.currency, 2, locale) })}` : ''}${i.mode === 'THROUGH_MONTRA' ? ` · ${t(i.paidToWallet ? 'services.instant.provider.earnings.inWallet' : 'services.instant.provider.earnings.heldMontra')}` : ''}`}
                  trailing={<Text variant="label">{formatMoney(i.net, i.currency, 2, locale)}</Text>}
                  chevron
                  onPress={() => router.push({ pathname: '/provider/instant/[id]', params: { id: i.jobId } })}
                />
              </View>
            ))}
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

export default signedInOnly('provider.screens.earnings', ProviderEarningsScreen);

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.between}>
      <Text tone={strong ? undefined : 'muted'} variant={strong ? 'label' : undefined}>{label}</Text>
      <Text variant={strong ? 'label' : undefined}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
