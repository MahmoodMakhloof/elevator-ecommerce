/**
 * OWNER: agent "PROVIDERS". One of my jobs (GET /service-jobs/:id) and its
 * offers. Contact details typed into an offer stay masked until «تواصل»
 * (POST …/offers/:id/contact), which records the reveal and unlocks rating
 * 24 h later. `?rate=<offerId>` (rating reminder push) highlights that offer.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Arrive,
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  ImageGrid,
  Loading,
  Screen,
  SectionHeader,
  Stars,
  TechsScene,
  Text,
  VoiceNotePlayer,
  apiErrorMessage,
  contractsApi,
  formatMoney,
  localizedName,
  placeLabel,
  relativeTime,
  servicesApi,
  toast,
  useApi,
  useI18n,
  usePolling,
  useTheme,
  useSession,
  useArrivals,
} from '@montra/core';
import { ContactSheet } from '../../../src/features/services/ContactSheet';
import { RateBox } from '../../../src/features/services/RateBox';
import { ReportSheet } from '../../../src/features/services/ReportSheet';
import { jobStatusTone } from '../../../src/features/services/status';
import { DealBox } from '../../../src/features/services/ContractKit';
import { GuestGate } from '../../../src/components/GuestGate';
import { SHOW_MONTRA_BOOKING } from '../../../src/features/services/flags';

export default function MyJobScreen() {
  const { id, rate, sent } = useLocalSearchParams<{ id: string; rate?: string; sent?: string }>();
  const reach = Number(sent) > 0 ? Number(sent) : null;
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: job, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => servicesApi.getMyJob(String(id), signal), [id], { enabled: signedIn });
  usePolling(refresh, 30_000, job?.status === 'OPEN');
  // v7 motion (visual only): offers that polling brings slide in.
  const isNew = useArrivals((job?.offers ?? []).map((o) => o.id), !!job);
  const [contact, setContact] = useState<{ name: string; c: servicesApi.ProviderContact } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reportOffer, setReportOffer] = useState<string | null>(null);

  if (!signedIn) return <Screen><GuestGate /></Screen>;
  if (loading && !job) return <Loading />;
  if (error || !job) return <ErrorState error={error} onRetry={reload} />;

  const money = (v: string | number | null, cur: string) => formatMoney(v, cur, job.country.currencyDecimals, locale);

  const onContact = async (o: servicesApi.JobOffer) => {
    setBusy(o.id);
    try {
      const c = await servicesApi.contactOffer(o.id);
      setContact({ name: o.provider.displayName, c });
      setData((prev) =>
        prev
          ? {
              ...prev,
              offers: prev.offers.map((x) =>
                x.id === o.id ? { ...x, contacted: true, contactedAt: new Date().toISOString(), revealId: c.revealId, rateableAt: c.rateableAt, note: c.note ?? x.note, availability: c.availability ?? x.availability, contactMasked: false } : x,
              ),
            }
          : prev,
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.contact.failed')));
    } finally {
      setBusy(null);
    }
  };

  const closeOrCancel = async (kind: 'close' | 'cancel') => {
    setBusy(kind);
    try {
      const r = kind === 'close' ? await servicesApi.closeJob(job.id) : await servicesApi.cancelJob(job.id);
      setData((prev) => (prev ? { ...prev, status: r.status, canClose: false } : prev));
      toast.success(t('services.job.closed'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.job.actionFailed')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('services.screens.job') }} />
      <View style={styles.gap}>
        <View style={styles.row}>
          <Text variant="heading" style={styles.flex}>
            {job.title}
          </Text>
          <Badge label={t(`services.status.${job.status}`)} tone={jobStatusTone(job.status)} />
        </View>
        <Text variant="small" tone="muted">
          {localizedName(job.category, locale)} · {job.reference} · {placeLabel(job, locale)}
        </Text>
        {job.status === 'OPEN' ? (
          <Text variant="small" tone="muted">
            {t('services.job.expires', { time: relativeTime(job.expiresAt, t) })}
          </Text>
        ) : null}
        {job.hiddenAt ? <Badge label={t('services.job.hidden')} tone="warning" /> : null}
        {job.description ? <Text>{job.description}</Text> : null}
        {job.images?.length ? <ImageGrid images={job.images} size={80} /> : null}
        {job.voiceNoteUrl ? <VoiceNotePlayer uri={job.voiceNoteUrl} /> : null}

        <DealBox deal={job.deal} submit={(input) => contractsApi.answerJobDeal(job.id, input)} onDone={(d) => setData((prev) => (prev ? { ...prev, deal: d } : prev))} />
        <SectionHeader title={t('services.job.offersTitle')} />
        {!job.offers.length ? (
          <>
            {/* v7 motion: an open job with no offers yet shows the request reaching nearby technicians. */}
            {job.status === 'OPEN' ? <TechsScene offers={false} /> : null}
            {job.status === 'OPEN' && reach ? <Text variant="label" center>{t('services.request.sent', { count: reach })}</Text> : null}
            <Text tone="muted">{t('services.job.noOffers')}</Text>
          </>
        ) : null}
        {job.offers.map((o) => (
          <Arrive key={o.id} animate={isNew(o.id)}>
          <Card style={rate === o.id ? { borderColor: theme.colors.electric, borderWidth: 2 } : undefined}>
            <View style={styles.gap}>
              <View style={styles.row}>
                <Avatar name={o.provider.displayName} uri={o.provider.logo} size={40} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{o.provider.displayName}</Text>
                  <View style={styles.row}>
                    {o.provider.ratingCount > 0 ? <Stars rating={o.provider.rating} size={12} /> : null}
                    <Text variant="small" tone="muted">
                      {t(`services.kind.${o.provider.kind}`)}
                    </Text>
                  </View>
                </View>
              </View>
              {o.visitFee != null ? (
                <Text>
                  {t('services.job.visitFee')}: {Number(o.visitFee) > 0 ? money(o.visitFee, o.currency) : t('services.job.freeVisit')}
                </Text>
              ) : null}
              {o.estimateMin != null ? (
                <Text>
                  {t('services.job.estimate')}: {money(o.estimateMin, o.currency)}
                  {o.estimateMax != null ? ` – ${money(o.estimateMax, o.currency)}` : ''}
                </Text>
              ) : null}
              {o.availability ? (
                <Text>
                  {t('services.job.availability')}: {o.availability}
                </Text>
              ) : null}
              {o.note ? <Text tone="muted">{o.note}</Text> : null}
              {o.contactMasked ? (
                <Text variant="small" tone="warning">
                  {t('services.job.masked')}
                </Text>
              ) : null}
              <View style={styles.row}>
                <Button
                  label={o.contacted ? t('services.job.contacted') : t('services.job.contact')}
                  variant="whatsapp"
                  icon="logo-whatsapp"
                  size="sm"
                  loading={busy === o.id}
                  onPress={() => void onContact(o)}
                />
                <Button
                  label={t('services.job.viewProfile')}
                  variant="ghost"
                  size="sm"
                  onPress={() => router.push({ pathname: '/technicians/[id]', params: { id: o.provider.id } })}
                />
              </View>
              {/* Booking through Montra is hidden: Montra takes no money (src/features/services/flags.ts). */}
              {SHOW_MONTRA_BOOKING && o.bookingAvailable ? <Button label={t('services.job.bookSoon')} variant="outline" size="sm" disabled /> : null}
              {o.contacted ? (
                <RateBox
                  rateableAt={o.rateableAt}
                  myReview={o.myReview}
                  submit={(input) => servicesApi.rateOffer(o.id, input)}
                  onDone={(review) =>
                    setData((prev) => (prev ? { ...prev, offers: prev.offers.map((x) => (x.id === o.id ? { ...x, myReview: { ...review, excludedReason: null } } : x)) } : prev))
                  }
                />
              ) : null}
              <Button label={t('services.job.report')} variant="ghost" size="sm" icon="flag-outline" onPress={() => setReportOffer(o.id)} />
            </View>
          </Card>
          </Arrive>
        ))}

        {job.canClose ? (
          <View style={styles.gapSm}>
            <Button label={t('services.job.close')} variant="primary" loading={busy === 'close'} onPress={() => void closeOrCancel('close')} />
            <Button label={t('services.job.cancel')} variant="ghost" loading={busy === 'cancel'} onPress={() => void closeOrCancel('cancel')} />
          </View>
        ) : null}
      </View>
      <ContactSheet visible={!!contact} onClose={() => setContact(null)} name={contact?.name ?? ''} contact={contact?.c ?? null} />
      <ReportSheet visible={!!reportOffer} onClose={() => setReportOffer(null)} target={reportOffer ? { targetType: 'OFFER', offerId: reportOffer } : null} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  gapSm: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
