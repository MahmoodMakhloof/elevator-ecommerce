/**
 * OWNER: agent "PROVIDERS". One job sent to me (GET /provider/jobs/:id, marks
 * it seen). The customer stays anonymous (badge only; text with phones is
 * masked). Offer: visit fee and/or an estimate range, availability, note
 * (PUT …/offer; edits are free, a new offer may need the monthly quota).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  ErrorState,
  ImageGrid,
  Input,
  DetailSkeleton,
  FloorIndicator, Modal,
  Screen,
  SectionHeader,
  Text,
  VoiceNotePlayer,
  apiErrorMessage,
  formatDate,
  formatMoney,
  localizedName,
  normalizeDigits,
  placeLabel,
  relativeTime,
  servicesApi,
  toast,
  useApi,
  useI18n, useSession,
  currencyLabel,
  type Money,
} from '@montra/core';
import { QuotaBanner } from '../../../src/features/provider/QuotaBanner';
import { CostRange } from '../../../src/features/services/JobOfferCard';
import { signedInOnly } from '../../../src/components/signedInOnly';

const REASONS: servicesApi.ServiceReportReason[] = ['SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'PROHIBITED', 'OTHER'];

const num = (s: string): number | undefined => {
  const v = normalizeDigits(s).replace(/,/g, '').trim();
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const str = (v: string | number | null | undefined) => (v == null ? '' : String(Number(v)));

function ProviderJobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const isCompany = useSession((s) => s.user?.proType === 'COMPANY');
  const { data: job, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => servicesApi.providerJob(String(id), signal), [id]);
  const [visitFee, setVisitFee] = useState('');
  const [estimateMin, setEstimateMin] = useState('');
  const [estimateMax, setEstimateMax] = useState('');
  const [availability, setAvailability] = useState('');
  const [note, setNote] = useState('');
  // v10: maintenance jobs — optional contract terms on the offer (all three or none).
  const [monthly, setMonthly] = useState('');
  const [visits, setVisits] = useState('');
  const [months, setMonths] = useState('');
  const [termsError, setTermsError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<servicesApi.ServiceReportReason | null>(null);
  const [reportNote, setReportNote] = useState('');

  const offer = job?.myOffer ?? null;
  useEffect(() => {
    if (!offer) return;
    setVisitFee(str(offer.visitFee));
    setEstimateMin(str(offer.estimateMin));
    setEstimateMax(str(offer.estimateMax));
    setAvailability(offer.availability ?? '');
    setNote(offer.note ?? '');
    setMonthly(str(offer.monthlyPrice));
    setVisits(str(offer.visitsPerMonth));
    setMonths(str(offer.months));
  }, [offer?.id, offer?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading && !job) return <DetailSkeleton />;
  if (error || !job) return <ErrorState error={error} onRetry={reload} />;

  const open = job.status === 'OPEN';
  // Contract terms are a company product (owner, 2026-12-21): technicians price per job.
  const contractJob = isCompany && servicesApi.isContractCategory(job.category?.slug);
  const send = async () => {
    const terms = [num(monthly), num(visits), num(months)];
    const given = terms.filter((v) => v !== undefined).length;
    if (contractJob && given > 0) {
      const [p, v, m] = terms;
      const bad =
        given !== 3 || !(p! > 0) || !Number.isInteger(v) || v! < 1 || v! > 8 || !Number.isInteger(m) || m! < 1 || m! > 36;
      if (bad) {
        setTermsError(given !== 3 ? t('provider.contractOffer.allThree') : t('provider.contractOffer.limits'));
        return;
      }
    }
    setTermsError(null);
    const input: servicesApi.SubmitServiceOfferInput = {
      visitFee: num(visitFee),
      estimateMin: num(estimateMin),
      estimateMax: num(estimateMax),
      availability: availability.trim() || undefined,
      note: note.trim() || undefined,
      ...(contractJob && given === 3 ? { monthlyPrice: terms[0], visitsPerMonth: terms[1], months: terms[2] } : {}),
    };
    if (input.visitFee == null && input.estimateMin == null && !input.note && input.monthlyPrice == null) {
      toast.error(t('provider.job.needOne'));
      return;
    }
    setBusy('send');
    try {
      const saved = await servicesApi.submitOffer(job.id, input);
      toast.success(offer ? t('provider.job.updated') : t('provider.job.sent'));
      setData((prev) => (prev ? { ...prev, myOffer: { ...prev.myOffer, ...saved } } : prev));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.job.failed')));
      void refresh();
    } finally {
      setBusy(null);
    }
  };
  const act = async (kind: 'withdraw' | 'decline') => {
    setBusy(kind);
    try {
      if (kind === 'withdraw') {
        await servicesApi.withdrawOffer(job.id);
        toast.success(t('provider.job.withdrawn'));
        await refresh();
      } else {
        await servicesApi.declineJob(job.id);
        toast.success(t('provider.job.declined'));
        router.back();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.job.failed')));
    } finally {
      setBusy(null);
    }
  };
  const sendReport = async () => {
    if (!reason) return;
    setBusy('report');
    try {
      await servicesApi.report({ targetType: 'JOB', jobId: job.id, reason, note: reportNote.trim() || undefined });
      toast.success(t('provider.report.sent'));
      setReporting(false);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.job.failed')));
    } finally {
      setBusy(null);
    }
  };
  const e = job.elevator;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('provider.screens.job') }} />
      <View style={styles.gap}>
        <Card tone="ink" style={styles.gap}>
          <Text variant="title" tone="onInk" accessibilityRole="header">
            {job.title}
          </Text>
          <View style={styles.wrapRow}>
            {job.urgent ? <Badge label={t('provider.inbox.urgent')} tone="danger" /> : null}
            <Badge label={t(`provider.status.${job.status}`)} tone={open ? 'onInk' : 'neutral'} />
            <Text variant="caption" tone="onInkMuted" style={styles.flex}>
              {[localizedName(job.category, locale), job.reference, placeLabel(job, locale)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {open ? (
            <FloorIndicator
              steps={['request', 'offers', 'contact', 'work', 'rating'].map((k) => t(`flows.floors.job.${k}`))}
              current={!offer || offer.status !== 'ACTIVE' ? 1 : offer.contacted ? 3 : 2}
              variant="dark"
              size="md"
              style={styles.floors}
            />
          ) : null}
          {open ? (
            <Text variant="caption" tone="onInkMuted">
              {t('provider.job.expires', { time: relativeTime(job.expiresAt, t) })}
            </Text>
          ) : null}
        </Card>
        {job.otherService ? <Text variant="bodyStrong">{job.otherService}</Text> : null}
        {job.description ? <Text>{job.description}</Text> : null}
        {job.images?.length ? <ImageGrid images={job.images} size={80} /> : null}
        {job.voiceNoteUrl ? <VoiceNotePlayer uri={job.voiceNoteUrl} /> : null}
        {e?.type || e?.floors || job.brand ? (
          <Text>
            {t('provider.job.elevator')}: {[e?.type ? t(`provider.elevator.${e.type}`) : null, e?.floors ? t('provider.job.floors', { count: e.floors }) : null, job.brand].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        {job.preferredTime || job.preferredDate ? (
          <Text>
            {t('provider.job.preferredTime')}: {[job.preferredTime, job.preferredDate ? formatDate(job.preferredDate, locale) : null].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('provider.job.requester')}:{' '}
          {job.requester.proType === 'COMPANY'
            ? `${t('provider.inbox.requesterCompany')}${job.requester.companyName ? ` · ${job.requester.companyName}` : ''}`
            : job.requester.proType === 'TECHNICIAN'
              ? t('provider.inbox.requesterTechnician')
              : t('provider.job.individual')}{' '}
          · {t('provider.job.jobsCount', { count: job.requester.jobsCount })}
        </Text>

        <SectionHeader title={t('provider.job.offerTitle')} />
        {offer?.hiddenAt ? <Badge label={t('provider.job.offerHidden', { reason: offer.hiddenReason ?? '' })} tone="warning" /> : null}
        {offer?.contacted ? <Badge label={t('provider.inbox.contacted')} tone="success" /> : null}
        {offer?.contacted && isCompany ? (
          <Button label={t('contracts.action.proposeFromJob')} variant="outline" size="sm" icon="document-text-outline" onPress={() => router.push({ pathname: '/provider/contract/new', params: { jobId: job.id } })} />
        ) : null}
        {/* What I offered stays readable once the form is gone: this is what the customer agreed to. */}
        {!open && offer ? <SentOffer offer={offer} decimals={job.country.currencyDecimals} /> : null}
        {!open ? <Text tone="muted">{t('provider.job.closed')}</Text> : null}
        {open && !job.canOffer && !offer ? <QuotaBanner plan={{ phase: 'SUBSCRIPTION', tier: 'FREE', limited: true, used: 0, limit: job.quota.limit ?? 0, remaining: 0, resetsAt: job.quota.resetsAt ?? null }} /> : null}
        {open && (job.canOffer || offer) ? (
          <Card>
            <View style={styles.gap}>
              <Text variant="caption" tone="muted">
                {t('provider.job.currency', { currency: currencyLabel(job.country.currency, locale) })}
              </Text>
              <Input label={t('provider.job.visitFee')} hint={t('provider.job.visitFeeHint')} value={visitFee} onChangeText={setVisitFee} keyboardType="decimal-pad" ltr />
              <View style={styles.row}>
                <Input label={t('provider.job.estimateMin')} value={estimateMin} onChangeText={setEstimateMin} keyboardType="decimal-pad" ltr containerStyle={styles.flex} />
                <Input label={t('provider.job.estimateMax')} value={estimateMax} onChangeText={setEstimateMax} keyboardType="decimal-pad" ltr containerStyle={styles.flex} />
              </View>
              <Input
                label={t('provider.job.availability')}
                placeholder={t('provider.job.availabilityPlaceholder')}
                value={availability}
                onChangeText={setAvailability}
                maxLength={200}
              />
              <Input label={t('provider.job.note')} hint={t('provider.job.contactHint')} value={note} onChangeText={setNote} multiline maxLength={2000} />
              {contractJob ? (
                <View style={styles.gap}>
                  <Text variant="label">{t('provider.contractOffer.title')}</Text>
                  <Text variant="caption" tone="muted">
                    {t('provider.contractOffer.hint')}
                  </Text>
                  <Input
                    label={t('provider.contractOffer.monthly', { currency: currencyLabel(job.country.currency, locale) })}
                    value={monthly}
                    onChangeText={(v) => {
                      setMonthly(v);
                      setTermsError(null);
                    }}
                    keyboardType="decimal-pad"
                    ltr
                  />
                  <View style={styles.row}>
                    <Input
                      label={t('provider.contractOffer.visits')}
                      value={visits}
                      onChangeText={(v) => {
                        setVisits(normalizeDigits(v).replace(/\D/g, ''));
                        setTermsError(null);
                      }}
                      keyboardType="number-pad"
                      maxLength={1}
                      ltr
                      containerStyle={styles.flex}
                    />
                    <Input
                      label={t('provider.contractOffer.months')}
                      value={months}
                      onChangeText={(v) => {
                        setMonths(normalizeDigits(v).replace(/\D/g, ''));
                        setTermsError(null);
                      }}
                      keyboardType="number-pad"
                      maxLength={2}
                      ltr
                      containerStyle={styles.flex}
                    />
                  </View>
                  {termsError ? (
                    <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
                      {termsError}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <Button label={offer?.status === 'ACTIVE' ? t('provider.job.update') : t('provider.job.send')} size="lg" loading={busy === 'send'} onPress={() => void send()} fullWidth />
              {offer?.status === 'ACTIVE' ? (
                <Pressable onPress={() => void act('withdraw')} disabled={!!busy} accessibilityRole="button" style={styles.quiet}>
                  <Text variant="bodyStrong" tone="danger">{t('provider.job.withdraw')}</Text>
                </Pressable>
              ) : null}
            </View>
          </Card>
        ) : null}
        {open && !offer ? <Button label={t('provider.job.decline')} variant="ghost" loading={busy === 'decline'} onPress={() => void act('decline')} /> : null}
        <Button label={t('provider.job.report')} variant="ghost" icon="flag-outline" onPress={() => setReporting(true)} />
      </View>
      <Modal
        visible={reporting}
        onClose={() => setReporting(false)}
        title={t('provider.report.title')}
        footer={<Button label={t('provider.report.send')} onPress={() => void sendReport()} loading={busy === 'report'} disabled={!reason} fullWidth />}
      >
        <View style={styles.wrap}>
          {REASONS.map((r) => (
            <Chip key={r} label={t(`provider.report.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        <Input label={t('provider.report.note')} value={reportNote} onChangeText={setReportNote} multiline maxLength={1000} />
      </Modal>
    </Screen>
  );
}

/** My offer in words, for a job that no longer takes offers. */
function SentOffer({ offer, decimals }: { offer: servicesApi.MyServiceOffer; decimals: number }) {
  const { t, locale } = useI18n();
  const money = (v: Money) => formatMoney(v, offer.currency, decimals, locale);
  const range = offer.estimateMin != null && offer.estimateMax != null && Number(offer.estimateMax) > Number(offer.estimateMin);
  const row = (label: string, value: ReactNode) => (
    <View style={styles.sentRow}>
      <Text tone="muted">{label}</Text>
      <View style={styles.sentValue}>{typeof value === 'string' ? <Text variant="bodyStrong" tabular>{value}</Text> : value}</View>
    </View>
  );
  return (
    <Card>
      <View style={styles.gap}>
        {offer.visitFee != null ? row(t('services.job.visitFee'), Number(offer.visitFee) > 0 ? money(offer.visitFee) : t('services.job.freeVisit')) : null}
        {offer.estimateMin != null
          ? row(
              t('services.job.estimate'),
              range ? <CostRange min={offer.estimateMin} max={offer.estimateMax} currency={offer.currency} decimals={decimals} variant="bodyStrong" /> : money(offer.estimateMin),
            )
          : null}
        {offer.monthlyPrice != null ? row(t('buyer.contract.monthly'), money(offer.monthlyPrice)) : null}
        {offer.availability ? row(t('services.job.availability'), offer.availability) : null}
        {offer.note ? <Text tone="muted">{offer.note}</Text> : null}
      </View>
    </Card>
  );
}

export default signedInOnly('provider.screens.job', ProviderJobScreen);

const styles = StyleSheet.create({
  gap: { gap: 8 },
  floors: { marginTop: 8 },
  wrapRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  quiet: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  flex: { flex: 1 },
  sentRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  sentValue: { flexShrink: 1 },
});
