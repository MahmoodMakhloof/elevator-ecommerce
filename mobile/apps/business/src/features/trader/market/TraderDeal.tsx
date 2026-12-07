/**
 * «هل تمت الصفقة؟» for the trader (v10 seller #6): asked 48 h after a customer
 * revealed my contact on this offer (push action 'trader-deal' → `deal=1`).
 * SOLD (+ approximate amount, request currency) or NOT_SOLD →
 * POST /trader/market/offers/:offerId/deal. Before the 48 h the API answers
 * 400 DEAL_REPORT_TOO_SOON with `retryAt`: shown as a friendly «بعد …».
 * The answer is stored beside the customer's own; re-answering overwrites.
 */

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Icon,
  Input,
  Modal,
  Text,
  apiErrorMessage,
  currencyLabel,
  formatDate,
  formatMoney,
  isApiError,
  marketApi,
  normalizeDigits,
  toast,
  useI18n,
  useTheme,
  type TraderDealOutcome,
  type TraderDealReport,
} from '@montra/core';

/** The card under the request when a customer took my number. */
export function TraderDealCard({ answer, onPress }: { answer: TraderDealReport | null; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const done = !!answer;
  const summary = answer
    ? answer.outcome === 'SOLD'
      ? answer.amount != null && answer.currency
        ? t('seller.deal.answeredSoldAmount', { amount: formatMoney(answer.amount, answer.currency, null, locale) })
        : t('seller.deal.answeredSold')
      : t('seller.deal.answeredNotSold')
    : t('seller.deal.cardHint');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('seller.deal.title')}. ${summary}`}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.muted : done ? c.card : c.actionSoft, borderRadius: theme.radius.lg, borderColor: c.border }]}
    >
      <Icon name={done ? 'checkmark-done-outline' : 'bag-check-outline'} size={22} color={done ? c.success : c.actionText} />
      <View style={styles.flex}>
        <Text variant="label">{done ? t('seller.deal.answeredTitle') : t('seller.deal.title')}</Text>
        <Text variant="small" tone="muted" numberOfLines={2}>
          {summary}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
    </Pressable>
  );
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[
        styles.option,
        {
          borderRadius: theme.radius.lg,
          borderColor: selected ? c.action : c.border,
          borderWidth: selected ? 2 : 1,
          backgroundColor: selected ? c.actionSoft : c.card,
          paddingHorizontal: selected ? 15 : 16,
        },
      ]}
    >
      <View style={[styles.radio, { borderColor: selected ? c.action : c.iconFaint }]}>
        {selected ? <View style={[styles.dot, { backgroundColor: c.action }]} /> : null}
      </View>
      <Text variant="bodyStrong" style={styles.flex}>
        {label}
      </Text>
    </Pressable>
  );
}

export function TraderDealSheet({
  visible,
  onClose,
  offerId,
  currency,
  decimals,
  title,
  onAnswered,
}: {
  visible: boolean;
  onClose: () => void;
  offerId: string;
  currency: string;
  decimals: number;
  title: string;
  onAnswered: (r: TraderDealReport) => void;
}) {
  const { t, locale } = useI18n();
  const [outcome, setOutcome] = useState<TraderDealOutcome | null>(null);
  const [amount, setAmount] = useState('');
  const [tooSoon, setTooSoon] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    if (visible) setTooSoon(null);
  }, [visible]);

  const send = async () => {
    if (!outcome || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const n = Number(normalizeDigits(amount).replace(/[,\s]/g, ''));
      const r = await marketApi.reportTraderDeal(offerId, {
        outcome,
        ...(outcome === 'SOLD' && Number.isFinite(n) && n > 0 ? { amount: Math.round(n * 10 ** decimals) / 10 ** decimals } : {}),
      });
      toast.success(t('seller.deal.thanks'));
      onAnswered(r);
      onClose();
    } catch (err) {
      const body = isApiError(err) ? (err.body as { code?: unknown; retryAt?: unknown } | undefined) : undefined;
      if (isApiError(err) && err.status === 400 && body?.code === 'DEAL_REPORT_TOO_SOON') {
        const at = typeof body.retryAt === 'string' ? body.retryAt : null;
        setTooSoon(at ? t('seller.deal.tooSoonAt', { date: formatDate(at, locale, true) }) : t('seller.deal.tooSoon'));
      } else {
        toast.error(apiErrorMessage(err, t('seller.deal.failed')));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('seller.deal.title')}
      footer={<Button label={t('seller.deal.send')} size="lg" fullWidth loading={busy} disabled={!outcome || !!tooSoon} onPress={() => void send()} />}
    >
      <Text variant="caption" tone="muted">
        {t('seller.deal.hint', { title })}
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        <Option label={t('seller.deal.SOLD')} selected={outcome === 'SOLD'} onPress={() => setOutcome('SOLD')} />
        <Option label={t('seller.deal.NOT_SOLD')} selected={outcome === 'NOT_SOLD'} onPress={() => setOutcome('NOT_SOLD')} />
      </View>
      {outcome === 'SOLD' ? (
        <Input
          label={t('seller.deal.amount', { currency: currencyLabel(currency, locale) })}
          value={amount}
          onChangeText={(v) => setAmount(normalizeDigits(v).replace(/[^\d.,]/g, ''))}
          keyboardType="decimal-pad"
          maxLength={13}
          ltr
        />
      ) : null}
      {tooSoon ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <Icon name="time-outline" size={20} />
          <Text variant="body" style={styles.flex}>
            {tooSoon}
          </Text>
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 64, borderWidth: StyleSheet.hairlineWidth },
  flex: { flex: 1, gap: 2 },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
});
