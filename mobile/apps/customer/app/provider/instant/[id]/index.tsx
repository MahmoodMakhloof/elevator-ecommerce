/**
 * «فني فوري»: the technician's job screen. Offered: masked preview + accept
 * (first come) with a countdown. Mine: customer, address, contact, then on the
 * way → arrived → visit report → waiting for the customer's payment
 * confirmation. Payment is direct (cash / transfer). Once paid he sees what Montra
 * takes and what he keeps, and can object inside the dispute window.
 */

import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, DetailSkeleton, ErrorState, Screen, Text, apiErrorMessage, formatMoney, localizedName, placeLabel, servicesApi, toast, useApi, useI18n, usePolling, useJobEvents, pollMs } from '@montra/core';
import { InstantReportCard } from '../../../../src/features/services/InstantJob';
import { DisputeBox } from '../../../../src/features/services/DisputeBox';
import { ETA_CHOICES, fmtSeconds, useCountdown } from '../../../../src/features/provider/InstantInbox';
import { signedInOnly } from '../../../../src/components/signedInOnly';

function ProviderInstantJobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const { data: job, error, loading, refresh, reload } = useApi((signal) => servicesApi.instantJob(String(id), signal), [id]);
  const { live } = useJobEvents(true, refresh);
  usePolling(refresh, pollMs(live, 5_000), true);
  const [busy, setBusy] = useState<string | null>(null);
  const [eta, setEta] = useState(30);
  const left = useCountdown(job?.offerExpiresAt ?? null);

  if (loading && !job) return <Screen padded={false}><DetailSkeleton blocks={3} /></Screen>;
  if (error || !job) return <Screen padded={false}><ErrorState error={error} onRetry={reload} /></Screen>;

  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.instant.failed')));
    } finally {
      setBusy(null);
      void reload();
    }
  };
  const decimals = job.country.currencyDecimals;
  const offered = !job.mine && job.state === 'DISPATCHING';

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('services.instant.provider.title') }} />
      <View style={styles.gap}>
        <Text variant="title" accessibilityRole="header">{job.title}</Text>
        <Text variant="caption" tone="muted">{[localizedName(job.category, locale), job.reference, placeLabel(job, locale)].filter(Boolean).join(' · ')}</Text>
        {job.description ? <Card><Text>{job.description}</Text></Card> : null}

        {offered ? (
          <Card style={styles.gap}>
            <View style={styles.between}>
              <Text variant="label">{t('services.instant.provider.offeredToYou')}</Text>
              <Badge label={fmtSeconds(left)} tone="neutral" />
            </View>
            {job.distanceKm != null ? <Text tone="muted">{t('services.instant.provider.km', { km: job.distanceKm.toFixed(1) })}</Text> : null}
            <View style={styles.wrap}>
              <Text variant="caption" tone="muted">{t('services.instant.provider.arriveIn')}</Text>
              {ETA_CHOICES.map((m) => (
                <Button key={m} label={t('services.instant.provider.minutes', { minutes: m })} size="sm" variant={eta === m ? 'primary' : 'outline'} onPress={() => setEta(m)} />
              ))}
            </View>
            <Button label={t('services.instant.provider.accept')} variant="electric" fullWidth loading={busy === 'accept'} disabled={busy !== null || left <= 0} onPress={() => void act('accept', () => servicesApi.instantAccept(String(id), eta), t('services.instant.provider.accepted'))} />
            <Button label={t('services.instant.provider.decline')} variant="outline" fullWidth disabled={busy !== null} onPress={() => void servicesApi.instantDecline(String(id)).finally(() => router.back())} />
          </Card>
        ) : null}
        {!job.mine && !offered ? <Text tone="muted">{t('services.instant.provider.taken')}</Text> : null}

        {job.mine ? (
          <>
            <Card style={styles.gap}>
              <Text variant="label" accessibilityRole="header">{t('services.instant.provider.customer')}</Text>
              {job.customer?.name ? <Text>{job.customer.name}</Text> : null}
              {job.address?.line ? <Text>{job.address.line}</Text> : null}
              <View style={styles.wrap}>
                {job.customer?.phone ? <Button label={job.customer.phone} variant="outline" size="sm" icon="call-outline" onPress={() => void Linking.openURL(`tel:${job.customer?.phone}`)} /> : null}
                {job.customer?.whatsappUrl ? <Button label={t('services.instant.whatsapp')} variant="outline" size="sm" icon="chatbubble-outline" onPress={() => void Linking.openURL(job.customer?.whatsappUrl as string)} /> : null}
                {job.address?.latitude != null && job.address.longitude != null ? (
                  <Button label={t('services.instant.provider.directions')} variant="outline" size="sm" icon="navigate-outline" onPress={() => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${job.address?.latitude},${job.address?.longitude}`)} />
                ) : null}
              </View>
            </Card>
            {job.can?.enRoute ? <Button label={t('services.instant.provider.enRoute')} variant="electric" size="lg" fullWidth loading={busy === 'route'} disabled={busy !== null} onPress={() => void act('route', () => servicesApi.instantEnRoute(String(id)), t('services.instant.provider.enRouteDone'))} /> : null}
            {job.can?.claimArrival ? <Button label={t('services.instant.provider.arrived')} variant="electric" size="lg" fullWidth loading={busy === 'arrived'} disabled={busy !== null} onPress={() => void act('arrived', () => servicesApi.instantArrived(String(id)), t('services.instant.provider.arrivedDone'))} /> : null}
            {job.state === 'ARRIVED' || job.state === 'REPORTED' ? (
              <Button label={job.report ? t('services.instant.provider.editReport') : t('services.instant.provider.writeReport')} variant="electric" fullWidth onPress={() => router.push({ pathname: '/provider/instant/[id]/report', params: { id: String(id) } })} />
            ) : null}
            {job.state === 'ARRIVED' && !job.report ? <Text tone="muted">{t('services.instant.provider.writeReportHint')}</Text> : null}
            {job.report ? <InstantReportCard report={job.report} decimals={decimals} /> : null}
            {job.state === 'REPORTED' ? <Text tone="muted">{t('services.instant.provider.awaitingPayment')}</Text> : null}
            {job.state === 'PAID' || job.state === 'SETTLED' ? <Text tone="muted">{t('services.instant.provider.paid')}</Text> : null}
            {job.state === 'DISPUTED' ? <Text tone="muted">{`${t('services.instant.provider.disputed')}${job.dispute?.reason ? ` «${job.dispute.reason}»` : ''}`}</Text> : null}
            {job.dispute?.resolution?.resolution && job.state !== 'DISPUTED' ? (
              <Text tone="muted">{`${t('services.instant.provider.decision', { outcome: t(`services.instant.provider.outcome.${job.dispute.resolution.resolution}`) })}${job.dispute.resolution.note ? ` — ${job.dispute.resolution.note}` : ''}`}</Text>
            ) : null}
            {job.money ? (
              <Card style={styles.gap}>
                <Text variant="label" accessibilityRole="header">{t('services.instant.provider.money.title')}</Text>
                <View style={styles.between}>
                  <Text tone="muted">{t(job.money.mode === 'THROUGH_MONTRA' ? 'services.instant.provider.money.paidMontra' : 'services.instant.provider.money.gross')}</Text>
                  <Text>{formatMoney(job.money.gross, job.money.currency, decimals, locale)}</Text>
                </View>
                {job.money.commission > 0 ? (
                  <View style={styles.between}>
                    <Text tone="muted">{t('services.instant.provider.money.commission', { percent: job.money.commissionPercent ?? 0 })}</Text>
                    <Text>{formatMoney(job.money.commission, job.money.currency, decimals, locale)}</Text>
                  </View>
                ) : null}
                <View style={styles.between}>
                  <Text variant="label">{t('services.instant.provider.money.net')}</Text>
                  <Text variant="label">{formatMoney(job.money.net, job.money.currency, decimals, locale)}</Text>
                </View>
                {job.money.mode === 'THROUGH_MONTRA' ? (
                  <Text variant="caption" tone="muted">
                    {job.money.paidToWallet
                      ? t('services.instant.provider.money.inWallet')
                      : job.money.heldByMontra && job.money.settleAfter
                        ? t('services.instant.provider.money.heldMontra', { date: new Date(job.money.settleAfter).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB') })
                        : ''}
                  </Text>
                ) : null}
                {job.money.mode !== 'THROUGH_MONTRA' && job.money.commission > 0 && !job.money.settled && job.money.settleAfter ? (
                  <Text variant="caption" tone="muted">{t('services.instant.provider.money.later', { date: new Date(job.money.settleAfter).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB') })}</Text>
                ) : null}
                {job.money.charge ? <Button label={t('services.instant.provider.money.invoice')} variant="outline" size="sm" onPress={() => router.push('/charges')} /> : null}
              </Card>
            ) : null}
            {job.can?.dispute ? (
              <DisputeBox
                onSubmit={async (r) => {
                  await servicesApi.instantProviderDispute(String(id), r);
                  await reload();
                }}
              />
            ) : null}
            {job.can?.cancel ? (
              <Button
                label={t('services.instant.cancel')}
                variant="outline"
                fullWidth
                disabled={busy !== null}
                onPress={() =>
                  Alert.alert(t('services.instant.provider.cancelAsk'), undefined, [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('services.instant.cancel'), style: 'destructive', onPress: () => void servicesApi.instantProviderCancel(String(id)).then(() => router.back()).catch((err) => toast.error(apiErrorMessage(err, t('services.instant.failed')))) },
                  ])
                }
              />
            ) : null}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

export default signedInOnly('provider.screens.job', ProviderInstantJobScreen);

const styles = StyleSheet.create({
  gap: { gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
