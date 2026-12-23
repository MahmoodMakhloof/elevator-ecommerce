/**
 * v10 «اطلب فني» sheets (buyer #5):
 *  - CloseJobSheet «مع من اتفقت؟»: a provider who sent an offer, or «من خارج
 *    مونترا», plus an optional price → POST /service-jobs/:id/close {deal?}.
 *    «أغلق دون تحديد» closes without an answer (the deal stays optional).
 *  - CancelJobSheet: optional reason (quick chips fill it) → …/cancel {reason?}.
 *  - ContractTerms: monthly price · visits per month · months on a maintenance offer.
 *  - AcceptContractSheet «اقبل العقد»: building address, elevators (optional,
 *    default 1), start date (chips: today / in a week / first of next month) →
 *    POST /service-jobs/offers/:offerId/accept-contract → the contract screen.
 * Double taps send once (ref guard); the server's MSA error is shown as is.
 */

import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Chip,
  Input,
  Modal,
  Text,
  apiErrorMessage,
  formatDate,
  formatMoney,
  normalizeDigits,
  servicesApi,
  toast,
  useI18n,
  useTheme,
  currencyLabel,
} from '@montra/core';
import { ChoiceRow } from '../../components/ChoiceRow';

const toNumber = (v: string) => Number(normalizeDigits(v).replace(/[,\s]/g, ''));
const cleanAmount = (v: string) => normalizeDigits(v).replace(/[^\d.,]/g, '');

type Job = servicesApi.JobDetail;
type Closed = { id: string; status: servicesApi.ServiceJobStatus };

export function CloseJobSheet({ visible, onClose, job, onClosed }: { visible: boolean; onClose: () => void; job: Job; onClosed: (r: Closed) => void }) {
  const { t, locale } = useI18n();
  // One choice per provider (a provider sends one offer per job; keep it safe anyway).
  const providers = useMemo(() => {
    const seen = new Set<string>();
    return job.offers.filter((o) => (seen.has(o.provider.id) ? false : (seen.add(o.provider.id), true)));
  }, [job.offers]);
  // «مع مَن اتفقت؟» on the job page asks the same: an answer given there is already chosen here.
  const answered = job.deal?.answer === 'HIRED' ? job.deal.providerId : job.deal?.answer === 'HIRED_ELSEWHERE' ? 'outside' : null;
  const [picked, setPick] = useState<string | null>(null); // provider id | 'outside'
  const pick = picked ?? answered;
  const [typed, setPrice] = useState<string | null>(null);
  const price = typed ?? (job.deal?.price ? String(job.deal.price) : '');
  const [busy, setBusy] = useState<'deal' | 'plain' | null>(null);
  const sending = useRef(false);

  const send = async (withDeal: boolean) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(withDeal ? 'deal' : 'plain');
    try {
      const n = toNumber(price);
      const deal: servicesApi.CloseJobDeal | undefined =
        withDeal && pick
          ? { ...(pick === 'outside' ? { outside: true } : { providerId: pick }), ...(Number.isFinite(n) && n > 0 ? { price: n } : {}) }
          : undefined;
      const r = await servicesApi.closeJob(job.id, deal);
      toast.success(deal ? t('buyer.job.closedThanks') : t('services.job.closed'));
      onClosed(r);
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.job.actionFailed')));
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  const priceHint = (o: servicesApi.JobOffer) =>
    o.visitFee != null && Number(o.visitFee) > 0
      ? t('buyer.job.visitFeeHint', { amount: formatMoney(o.visitFee, o.currency, job.country.currencyDecimals, locale) })
      : null;

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('buyer.job.closeTitle')}
      footer={
        <View style={styles.footer}>
          <Button label={t('buyer.job.closeConfirm')} size="lg" fullWidth loading={busy === 'deal'} disabled={!pick || !!busy} onPress={() => void send(true)} />
          <Button label={t('buyer.job.closeSkip')} variant="ghost" fullWidth loading={busy === 'plain'} disabled={!!busy} onPress={() => void send(false)} />
        </View>
      }
    >
      <Text variant="caption" tone="muted">
        {t('buyer.job.closeHint')}
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {providers.map((o) => (
          <ChoiceRow key={o.provider.id} label={o.provider.displayName} hint={priceHint(o)} selected={pick === o.provider.id} onPress={() => setPick(o.provider.id)} />
        ))}
        <ChoiceRow label={t('buyer.job.outside')} selected={pick === 'outside'} onPress={() => setPick('outside')} />
      </View>
      {pick ? (
        <Input
          label={t('buyer.job.price', { currency: currencyLabel(job.country.currency, locale) })}
          value={price}
          onChangeText={(v) => setPrice(cleanAmount(v))}
          keyboardType="decimal-pad"
          maxLength={12}
          ltr
        />
      ) : null}
    </Modal>
  );
}

const CANCEL_REASONS = ['fixed', 'noNeed', 'tooExpensive', 'noOffers'] as const;

export function CancelJobSheet({ visible, onClose, job, onCancelled }: { visible: boolean; onClose: () => void; job: Job; onCancelled: (r: Closed) => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const r = await servicesApi.cancelJob(job.id, reason.trim().slice(0, 500) || undefined);
      toast.success(t('buyer.job.cancelled'));
      onCancelled(r);
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.job.actionFailed')));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('buyer.job.cancelTitle')}
      footer={
        <View style={styles.footer}>
          <Button label={t('buyer.job.cancelConfirm')} variant="destructive" size="lg" fullWidth loading={busy} onPress={() => void send()} />
          <Button label={t('buyer.job.keep')} variant="ghost" fullWidth disabled={busy} onPress={onClose} />
        </View>
      }
    >
      <Text variant="body">{t('buyer.job.cancelBody')}</Text>
      <View style={styles.chips}>
        {CANCEL_REASONS.map((k) => {
          const label = t(`buyer.job.reasons.${k}`);
          return <Chip key={k} label={label} selected={reason === label} onPress={() => setReason(reason === label ? '' : label)} />;
        })}
      </View>
      <Input label={t('buyer.job.reasonLabel')} value={reason} onChangeText={setReason} maxLength={500} multiline />
    </Modal>
  );
}

/** The contract terms carried by a maintenance offer (null when it has none). */
export function ContractTerms({ offer, decimals }: { offer: servicesApi.JobOffer; decimals: number }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  if (offer.monthlyPrice == null || offer.visitsPerMonth == null || offer.months == null) return null;
  const rows: Array<[string, string]> = [
    [t('buyer.contract.monthly'), formatMoney(offer.monthlyPrice, offer.currency, decimals, locale)],
    [t('buyer.contract.visits'), t('buyer.contract.visitsValue', { count: offer.visitsPerMonth })],
    [t('buyer.contract.months'), t('buyer.contract.monthsValue', { count: offer.months })],
  ];
  return (
    <View style={[styles.terms, { backgroundColor: theme.colors.actionSoft, borderRadius: theme.radius.lg }]}>
      <Text variant="label">{t('buyer.contract.title')}</Text>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.row}>
          <Text variant="body" tone="muted" style={styles.flex}>
            {k}
          </Text>
          <Text variant="bodyStrong" tabular>
            {v}
          </Text>
        </View>
      ))}
      <Text variant="caption" tone="muted">
        {t('buyer.contract.offPlatform')}
      </Text>
    </View>
  );
}

type StartKey = 'today' | 'week' | 'nextMonth';

function startDate(k: StartKey, now = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (k === 'week') d.setDate(d.getDate() + 7);
  if (k === 'nextMonth') return new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return d;
}

/** Local calendar day as YYYY-MM-DD (the API reads it as that date). */
function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function AcceptContractSheet({ visible, onClose, offer, onAccepted }: { visible: boolean; onClose: () => void; offer: servicesApi.JobOffer | null; onAccepted: () => void }) {
  const { t, locale } = useI18n();
  const [address, setAddress] = useState('');
  const [elevators, setElevators] = useState('1');
  const [start, setStart] = useState<StartKey>('today');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const count = Math.round(toNumber(elevators));
  const valid = address.trim().length >= 3 && Number.isFinite(count) && count >= 1 && count <= 200;

  const send = async () => {
    if (!offer || sending.current) return;
    if (address.trim().length < 3) {
      setError(t('buyer.contract.addressRequired'));
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const c = await servicesApi.acceptContractOffer(offer.id, {
        buildingAddress: address.trim().slice(0, 300),
        elevatorsCount: count >= 1 ? count : undefined,
        startDate: isoDay(startDate(start)),
      });
      toast.success(t('buyer.contract.accepted'));
      onAccepted();
      onClose();
      router.push({ pathname: '/technicians/contracts/[id]', params: { id: c.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.job.actionFailed')));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('buyer.contract.acceptTitle')}
      footer={<Button label={t('buyer.contract.accept')} variant="electric" size="lg" fullWidth loading={busy} disabled={!valid} onPress={() => void send()} />}
    >
      {offer ? <Text variant="caption" tone="muted">{t('buyer.contract.acceptHint', { name: offer.provider.displayName })}</Text> : null}
      <Input
        label={t('buyer.contract.address')}
        placeholder={t('buyer.contract.addressPlaceholder')}
        value={address}
        onChangeText={(v) => {
          setAddress(v);
          if (error) setError(null);
        }}
        maxLength={300}
        error={error}
      />
      <Input
        label={t('buyer.contract.elevators')}
        value={elevators}
        onChangeText={(v) => setElevators(normalizeDigits(v).replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={3}
        ltr
      />
      <Text variant="label">{t('buyer.contract.start')}</Text>
      <View style={styles.chips}>
        {(['today', 'week', 'nextMonth'] as const).map((k) => (
          <Chip key={k} label={`${t(`buyer.contract.startOptions.${k}`)} · ${formatDate(startDate(k), locale)}`} selected={start === k} onPress={() => setStart(k)} />
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 4 },
  options: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  terms: { gap: 8, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
