/**
 * OWNER: agent "PROVIDERS". One of my jobs (GET /service-jobs/:id) and its
 * offers. Contact details typed into an offer stay masked until «تواصل»
 * (POST …/offers/:id/contact), which records the reveal and unlocks rating
 * 24 h later. `?rate=<offerId>` (rating reminder push) highlights that offer.
 * v10: «وجدت فنيًا» asks «مع من اتفقت؟» (+ price) in the close sheet, cancel takes
 * an optional reason, maintenance offers show their contract terms and «اقبل
 * العقد». No booking through Montra (the endpoint always answers 409).
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Arrive,
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  ImageGrid,
  DetailSkeleton,
  Divider,
  FloorIndicator,
  Icon,
  Modal,
  Price,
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
  useJobEvents,
  pollMs,
  useTheme,
  useSession,
  useArrivals,
} from '@montra/core';
import { ContactSheet } from '../../../src/features/services/ContactSheet';
import { RateBox } from '../../../src/features/services/RateBox';
import { ReportSheet } from '../../../src/features/services/ReportSheet';
import { WorkGallery } from '../../../src/features/services/WorkGallery';
import { jobStatusTone } from '../../../src/features/services/status';
import { DealBox } from '../../../src/features/services/ContractKit';
import { GuestGate } from '../../../src/components/GuestGate';
import { AcceptContractSheet, CancelJobSheet, CloseJobSheet, ContractTerms } from '../../../src/features/services/JobSheets';
import { SupportAboutRow } from '../../../src/features/support/ref';
import { InstantStepper } from '../../../src/features/services/InstantJob';

export default function MyJobScreen() {
  const { id, rate, sent } = useLocalSearchParams<{ id: string; rate?: string; sent?: string }>();
  const reach = Number(sent) > 0 ? Number(sent) : null;
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: job, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => servicesApi.getMyJob(String(id), signal), [id], { enabled: signedIn });
  // Instant jobs push `job.updated`; refetch on it, and keep polling as the fallback.
  const { live } = useJobEvents(signedIn, refresh);
  usePolling(refresh, pollMs(live, 30_000), job?.status === 'OPEN');
  // v7 motion (visual only): offers that polling brings slide in.
  const isNew = useArrivals((job?.offers ?? []).map((o) => o.id), !!job);
  const [contact, setContact] = useState<{ name: string; c: servicesApi.ProviderContact } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reportOffer, setReportOffer] = useState<string | null>(null);
  // ?rate=<offerId> (rating reminder) opens that offer's sheet.
  const [openId, setOpenId] = useState<string | null>(rate ? String(rate) : null);
  const [jobSheet, setJobSheet] = useState<'close' | 'cancel' | null>(null);
  const [contractOffer, setContractOffer] = useState<servicesApi.JobOffer | null>(null);

  if (!signedIn) return <Screen><GuestGate /></Screen>;
  if (loading && !job) return <Screen padded={false}><DetailSkeleton blocks={3} /></Screen>;
  if (error || !job) return <Screen padded={false}><ErrorState error={error} onRetry={reload} /></Screen>;

  // «فني فوري»: an INSTANT job has its own live stepper until it falls back to offers.
  if (job.instant && job.instant.state !== 'FELL_BACK') {
    return (
      <Screen scroll refreshing={refreshing} onRefresh={refresh}>
        <Stack.Screen options={{ title: t('services.screens.job') }} />
        <Card tone="ink" style={styles.gap}>
          <Text variant="title" tone="onInk" accessibilityRole="header">{job.title}</Text>
          <Text variant="caption" tone="onInkMuted">{[localizedName(job.category, locale), job.reference, placeLabel(job, locale)].filter(Boolean).join(' · ')}</Text>
        </Card>
        <InstantStepper jobId={job.id} decimals={job.country.currencyDecimals} initial={job.instant} onFellBack={() => void reload()} />
      </Screen>
    );
  }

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

  const onEnded = (r: { status: servicesApi.ServiceJobStatus }) => setData((prev) => (prev ? { ...prev, status: r.status, canClose: false } : prev));

  const c = theme.colors;
  const sel = openId ? job.offers.find((o) => o.id === openId) ?? null : null;
  const floors = ['request', 'offers', 'contact', 'work', 'rating'].map((k) => t(`flows.floors.job.${k}`));
  // Where the job stands: request → offers → contact → work → rating.
  const floor = job.offers.some((o) => o.myReview) ? 5 : job.deal?.answer === 'HIRED' ? 4 : job.offers.some((o) => o.contacted) ? 3 : job.offers.length ? 2 : 1;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('services.screens.job') }} />
      <Card tone="ink" style={styles.gap}>
        <Text variant="title" tone="onInk" accessibilityRole="header">
          {job.title}
        </Text>
        <View style={styles.row}>
          <Badge label={t(`services.status.${job.status}`)} tone={job.status === 'OPEN' ? 'onInk' : jobStatusTone(job.status)} />
          <Text variant="caption" tone="onInkMuted" style={styles.flex}>
            {[localizedName(job.category, locale), job.reference, placeLabel(job, locale)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {job.status === 'OPEN' ? <FloorIndicator steps={floors} current={floor} variant="dark" size="md" style={styles.floors} /> : null}
        {job.status === 'OPEN' ? (
          <Text variant="caption" tone="onInkMuted">
            {t('services.job.expires', { time: relativeTime(job.expiresAt, t) })}
          </Text>
        ) : null}
      </Card>
      {job.hiddenAt ? <Badge label={t('services.job.hidden')} tone="warning" /> : null}

      <DealBox deal={job.deal} submit={(input) => contractsApi.answerJobDeal(job.id, input)} onDone={(d) => setData((prev) => (prev ? { ...prev, deal: d } : prev))} />
      <SectionHeader title={t('services.job.offersTitle')} />
      {!job.offers.length ? (
        <Card style={styles.gap}>
          {/* v7 motion: an open job with no offers yet shows the request reaching nearby technicians. */}
          {job.status === 'OPEN' ? <TechsScene offers={false} /> : null}
          {job.status === 'OPEN' && reach ? <Text variant="label" center>{t('services.request.sent', { count: reach })}</Text> : null}
          <Text tone="muted" center>{t('services.job.noOffers')}</Text>
        </Card>
      ) : (
        <Card padded={false}>
          {job.offers.map((o, i) => (
            <Arrive key={o.id} animate={isNew(o.id)}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => setOpenId(o.id)}
                accessibilityRole="button"
                accessibilityLabel={o.provider.displayName}
                testID="job-offer-row"
                style={({ pressed }) => [styles.offerRow, { backgroundColor: pressed ? c.muted : rate === o.id ? c.actionSoft : 'transparent' }]}
              >
                <Avatar name={o.provider.displayName} uri={o.provider.logo} size={40} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={1}>{o.provider.displayName}</Text>
                  <View style={styles.row}>
                    {o.provider.ratingCount > 0 ? <Stars rating={o.provider.rating} size={12} /> : null}
                    <Text variant="caption" tone="muted">{t(`services.kind.${o.provider.kind}`)}</Text>
                    {o.contacted ? <Badge label={t('services.job.contacted')} tone="verified" size="sm" /> : null}
                  </View>
                </View>
                {o.visitFee != null ? (
                  Number(o.visitFee) > 0 ? (
                    <Price amount={o.visitFee} currency={o.currency} decimals={job.country.currencyDecimals} variant="bodyStrong" />
                  ) : (
                    <Text variant="caption" tone="success">{t('services.job.freeVisit')}</Text>
                  )
                ) : o.estimateMin != null ? (
                  <Price amount={o.estimateMin} currency={o.currency} decimals={job.country.currencyDecimals} variant="bodyStrong" />
                ) : null}
                <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
              </Pressable>
            </Arrive>
          ))}
        </Card>
      )}

      <SectionHeader title={t('flows.common.details')} />
      <Card style={styles.gap}>
        {job.otherService ? <Text variant="bodyStrong">{job.otherService}</Text> : null}
        {job.description ? <Text>{job.description}</Text> : null}
        {job.images?.length ? <ImageGrid images={job.images} size={80} /> : null}
        {job.voiceNoteUrl ? <VoiceNotePlayer uri={job.voiceNoteUrl} /> : null}
      </Card>

      {job.canClose ? (
        <View style={styles.gapSm}>
          <Button label={t('services.job.close')} variant="outline" onPress={() => setJobSheet('close')} fullWidth />
          <Pressable onPress={() => setJobSheet('cancel')} disabled={!!busy} accessibilityRole="button" style={styles.quiet}>
            <Text variant="bodyStrong" tone="danger">{t('services.job.cancel')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* The offer sheet: details, the only «تواصل», rating, report. */}
      <Modal
        visible={!!sel}
        onClose={() => setOpenId(null)}
        title={sel?.provider.displayName ?? ''}
        footer={
          sel ? (
            <Button
              label={sel.contacted ? t('services.job.contacted') : t('services.job.contact')}
              icon="logo-whatsapp"
              size="lg"
              loading={busy === sel.id}
              onPress={() => void onContact(sel)}
              fullWidth
            />
          ) : undefined
        }
      >
        {sel ? (
          <View style={styles.gap}>
            {sel.visitFee != null ? (
              <View style={styles.row}>
                <Text variant="body" tone="muted" style={styles.flex}>{t('services.job.visitFee')}</Text>
                <Text variant="bodyStrong" tabular>{Number(sel.visitFee) > 0 ? money(sel.visitFee, sel.currency) : t('services.job.freeVisit')}</Text>
              </View>
            ) : null}
            {sel.estimateMin != null ? (
              <View style={styles.row}>
                <Text variant="body" tone="muted" style={styles.flex}>{t('services.job.estimate')}</Text>
                <Text variant="bodyStrong" tabular style={styles.ltr}>
                  {money(sel.estimateMin, sel.currency)}
                  {sel.estimateMax != null ? ` – ${money(sel.estimateMax, sel.currency)}` : ''}
                </Text>
              </View>
            ) : null}
            {sel.availability ? (
              <View style={styles.row}>
                <Text variant="body" tone="muted" style={styles.flex}>{t('services.job.availability')}</Text>
                <Text variant="body">{sel.availability}</Text>
              </View>
            ) : null}
            {sel.note ? <Text tone="muted">{sel.note}</Text> : null}
            {sel.works ? (
              <View style={styles.gapSm}>
                <Text variant="label">{t('services.works.inOffer', { service: localizedName(sel.works.category, locale) })}</Text>
                <WorkGallery groups={[sel.works]} showService={false} />
              </View>
            ) : null}
            <ContractTerms offer={sel} decimals={job.country.currencyDecimals} />
            {sel.contractOffer ? (
              <Button
                label={t('buyer.contract.accept')}
                variant="electric"
                icon="document-text-outline"
                onPress={() => {
                  setOpenId(null);
                  setContractOffer(sel);
                }}
                fullWidth
              />
            ) : null}
            {sel.contactMasked ? <Text variant="caption" tone="warning">{t('services.job.masked')}</Text> : null}
            <Button
              label={t('services.job.viewProfile')}
              variant="ghost"
              onPress={() => {
                setOpenId(null);
                router.push({ pathname: '/technicians/[id]', params: { id: sel.provider.id } });
              }}
              style={styles.start}
            />
            {sel.contacted ? (
              <RateBox
                rateableAt={sel.rateableAt}
                myReview={sel.myReview}
                submit={(input) => servicesApi.rateOffer(sel.id, input)}
                onDone={(review) =>
                  setData((prev) => (prev ? { ...prev, offers: prev.offers.map((x) => (x.id === sel.id ? { ...x, myReview: { ...review, excludedReason: null } } : x)) } : prev))
                }
              />
            ) : null}
            <Button label={t('services.job.report')} variant="ghost" icon="flag-outline" onPress={() => { setOpenId(null); setReportOffer(sel.id); }} style={styles.start} />
          </View>
        ) : null}
      </Modal>
      <SupportAboutRow type="JOB" id={job.id} label={t('buyer.job.ref', { reference: job.reference })} />
      <CloseJobSheet visible={jobSheet === 'close'} onClose={() => setJobSheet(null)} job={job} onClosed={onEnded} />
      <CancelJobSheet visible={jobSheet === 'cancel'} onClose={() => setJobSheet(null)} job={job} onCancelled={onEnded} />
      <AcceptContractSheet visible={!!contractOffer} onClose={() => setContractOffer(null)} offer={contractOffer} onAccepted={() => void refresh()} />
      <ContactSheet visible={!!contact} onClose={() => setContact(null)} name={contact?.name ?? ''} contact={contact?.c ?? null} />
      <ReportSheet visible={!!reportOffer} onClose={() => setReportOffer(null)} target={reportOffer ? { targetType: 'OFFER', offerId: reportOffer } : null} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  gapSm: { gap: 4 },
  floors: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  offerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
  start: { alignSelf: 'flex-start' },
  quiet: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
