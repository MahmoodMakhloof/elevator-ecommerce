/**
 * T-Deal «هل اشتريت؟» — bottom sheet (layer 3) that collects the deal answer
 * (POST /market/requests/:id/deal, market-deals) and, when allowed, the
 * trader's rating in the same tap. Options: «نعم، من <تاجر>» for every trader
 * whose contact was revealed, «نعم، من تاجر آخر», «لم أشترِ بعد», «لم أعد
 * أحتاجها». The price is prefilled with that trader's offer. Stars show only
 * when that offer can be rated now (rateableAt passed, not rated yet).
 * Changing an earlier answer preselects it (outcome, trader, amount). A price is only prefilled
 * when it is a positive number (never «0»). Double taps send once (ref guard).
 * v10: the choices follow `request.dealOutcomes` (no reveal → only «من مكان آخر» /
 * «لم أشترِ بعد» / «لم أعد أحتاجها», with the «هل حصلت على القطعة؟» title), and
 * «من مكان آخر» takes an optional seller name (sellerName).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type ScrollView } from 'react-native';
import {
  Button,
  FloorIndicator,
  Input,
  Stars,
  Text,
  currencyLabel,
  errorMessage,
  marketApi,
  marketFloors,
  pilotApi,
  normalizeDigits,
  toast,
  useFontFamily,
  useI18n,
  useTheme,
  Modal,
  type DealOutcome,
  type PartOffer,
  type PartRequestDetail,
} from '@montra/core';
import { FLOOR } from './stage';

/** Backend market-deals.SELLER_NAME_MAX. */
const SELLER_NAME_MAX = 150;

type Choice = { key: string; outcome: DealOutcome; traderId?: string; label: string };

interface Props {
  visible: boolean;
  onClose: () => void;
  request: PartRequestDetail;
  /** Preselect this trader (opened from their contact screen). */
  traderId?: string | null;
  onDone: () => void;
}

function rateableNow(o: PartOffer | undefined): boolean {
  return !!o && !o.montra && !o.myReview && !!o.rateableAt && new Date(o.rateableAt).getTime() <= Date.now();
}

export function DealSheet({ visible, onClose, request, traderId, onDone }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const fontFamily = useFontFamily()('700');
  // The server says which answers fit (no reveal: they cannot have bought from a Montra trader).
  const allowed = request.dealOutcomes ?? null;
  const noReveal = !!allowed && !allowed.includes('BOUGHT');
  const traders = noReveal ? [] : request.revealedTraders ?? [];
  const choices: Choice[] = useMemo(
    () =>
      [
        ...traders.map((x) => ({ key: `b:${x.id}`, outcome: 'BOUGHT' as const, traderId: x.id, label: t('journey.deal.boughtFrom', { name: x.companyName }) })),
        { key: 'else', outcome: 'BOUGHT_ELSEWHERE' as const, label: t('journey.deal.elsewhere') },
        { key: 'not', outcome: 'NOT_YET' as const, label: t('journey.deal.notYet') },
        { key: 'gave', outcome: 'GAVE_UP' as const, label: t('journey.deal.gaveUp') },
      ].filter((x) => !allowed || allowed.includes(x.outcome)),
    [traders, allowed, t],
  );
  // An earlier answer wins (the sheet is then «change my answer»), then the trader we were opened for.
  const previous = request.deal ?? null;
  const previousChoice = previous
    ? choices.find((x) => (previous.outcome === 'BOUGHT' ? x.traderId === previous.traderId && !!x.traderId : x.outcome === previous.outcome && !x.traderId)) ?? null
    : null;
  const initial =
    previousChoice || (traderId && choices.find((x) => x.traderId === traderId)) || (traders.length === 1 ? choices[0] : null);
  const [choice, setChoice] = useState<Choice | null>(initial);
  const [amount, setAmount] = useState('');
  const [sellerName, setSellerName] = useState(request.deal?.sellerName ?? '');
  const sending = useRef(false);
  const body = useRef<ScrollView | null>(null);
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  // «أكّد واكسب» (docs/DEAL_REWARD.md): the reward for confirming and rating, if this country has one.
  const [reward, setReward] = useState<{ amount: number; currency: string } | null>(null);
  useEffect(() => {
    if (!visible || noReveal || request.deal || !request.countryCode) return undefined;
    const ac = new AbortController();
    pilotApi
      .dealRewardOffer(request.countryCode, ac.signal)
      .then((r) => setReward(r.amount && r.currency ? { amount: r.amount, currency: r.currency } : null))
      .catch(() => undefined);
    return () => ac.abort();
  }, [visible, noReveal, request.deal, request.countryCode]);

  const offer = choice?.traderId ? request.offers.find((o) => o.trader.id === choice.traderId) : undefined;
  const bought = choice?.outcome === 'BOUGHT' || choice?.outcome === 'BOUGHT_ELSEWHERE';
  const canRate = choice?.outcome === 'BOUGHT' && rateableNow(offer);

  // Prefill «بكم اشتريت؟»: the earlier answer's amount for the same choice, else that trader's
  // offer (the customer corrects it if needed). Never a «0» or a non-number.
  useEffect(() => {
    const positive = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? String(n) : '');
    if (previousChoice && choice?.key === previousChoice.key && positive(previous?.amount)) setAmount(positive(previous?.amount));
    else if (offer) setAmount(positive(offer.total ?? Number(offer.minPrice)));
    else if (choice?.outcome !== 'BOUGHT_ELSEWHERE') setAmount('');
    setRating(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice?.key]);

  // «بكم اشتريت؟» sits under the choices: once it appears, bring it (and the stars) into view
  // so the field is never left hidden under the pinned «تأكيد».
  useEffect(() => {
    if (!visible || !bought) return undefined;
    const timer = setTimeout(() => body.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(timer);
  }, [visible, bought, choice?.key]);

  useEffect(() => {
    if (visible) setChoice(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const send = async () => {
    if (!choice || sending.current) return;
    sending.current = true;
    const n = Number(normalizeDigits(amount).replace(/[,\s]/g, ''));
    setBusy(true);
    try {
      await marketApi.answerDeal(request.id, {
        outcome: choice.outcome,
        traderId: choice.outcome === 'BOUGHT' ? choice.traderId : undefined,
        amount: bought && n > 0 ? n : undefined,
        sellerName: choice.outcome === 'BOUGHT_ELSEWHERE' && sellerName.trim() ? sellerName.trim().slice(0, SELLER_NAME_MAX) : undefined,
      });
      if (canRate && rating > 0 && offer) {
        await marketApi.rateOffer(offer.id, { rating }).catch(() => toast.info(t('journey.deal.rateLater')));
      }
      toast.success(t('market.deal.thanks'));
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      scrollRef={body}
      footer={<Button label={t('journey.deal.confirm')} size="lg" fullWidth loading={busy} disabled={!choice} onPress={() => void send()} />}
    >
      <FloorIndicator steps={marketFloors(t)} current={FLOOR.deal} />
      <View style={styles.heading}>
        <Text variant="title" accessibilityRole="header" style={styles.h1}>
          {noReveal ? t('buyer.deal.noRevealTitle', { title: request.title }) : t('journey.deal.title', { title: request.title })}
        </Text>
        <Text variant="caption" tone="muted">
          {noReveal ? t('buyer.deal.noRevealSubtitle') : t('journey.deal.subtitle')}
        </Text>
      </View>
      {reward ? (
        <View style={[styles.reward, { backgroundColor: c.successSoft }]} testID="deal-reward-hint">
          <Text variant="caption" style={{ color: c.success }}>
            {t('journey.deal.rewardHint', {
              amount: new Intl.NumberFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en').format(reward.amount),
              currency: currencyLabel(reward.currency, locale),
            })}
          </Text>
        </View>
      ) : null}
      <View style={styles.options} accessibilityRole="radiogroup">
        {choices.map((x) => {
          const on = choice?.key === x.key;
          return (
            <Pressable
              key={x.key}
              onPress={() => setChoice(x)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[
                styles.option,
                {
                  borderRadius: theme.radius.lg,
                  borderColor: on ? c.action : c.border,
                  borderWidth: on ? 2 : 1,
                  backgroundColor: on ? c.actionSoft : c.card,
                  paddingHorizontal: on ? 15 : 16,
                },
              ]}
            >
              <View style={[styles.radio, { borderColor: on ? c.action : c.iconFaint }]}>
                {on ? <View style={[styles.dot, { backgroundColor: c.action }]} /> : null}
              </View>
              <Text variant="bodyStrong" style={styles.flex}>
                {x.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {choice?.outcome === 'BOUGHT_ELSEWHERE' ? (
        <Input
          label={t('buyer.deal.sellerName')}
          placeholder={t('buyer.deal.sellerNamePlaceholder')}
          value={sellerName}
          onChangeText={setSellerName}
          maxLength={SELLER_NAME_MAX}
          returnKeyType="done"
        />
      ) : null}
      {bought ? (
        <View style={styles.pair}>
          <View style={styles.flexGap}>
            <Text variant="label" nativeID="dealAmount">
              {t('journey.deal.amount')}
            </Text>
            <View style={[styles.amount, { borderColor: c.borderStrong, borderRadius: theme.radius.md, backgroundColor: c.card }]}>
              <TextInput
                value={amount}
                onChangeText={(v) => setAmount(normalizeDigits(v).replace(/[^\d.,]/g, ''))}
                keyboardType="decimal-pad"
                maxLength={12}
                accessibilityLabelledBy="dealAmount"
                accessibilityLabel={t('journey.deal.amount')}
                style={[styles.amountInput, { color: c.text, includeFontPadding: false }, fontFamily ? { fontFamily, fontWeight: 'normal' } : { fontWeight: '700' }]}
              />
              <Text variant="small" tone="muted">
                {currencyLabel(request.country.currency, locale)}
              </Text>
            </View>
          </View>
          {canRate ? (
            <View style={styles.flexGap}>
              <Text variant="label">{t('journey.deal.rate')}</Text>
              <View style={styles.stars}>
                <Stars rating={rating} size={28} onChange={setRating} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 4 },
  reward: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { fontSize: 22, lineHeight: 30 },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1 },
  flexGap: { gap: 8 },
  // Stacked: five 44 px stars (220 px) do not fit beside the amount on a phone.
  pair: { gap: 16 },
  amount: { height: 48, borderWidth: 1.5, flexDirection: 'row', direction: 'ltr', alignItems: 'center', paddingHorizontal: 12, gap: 8 },
  amountInput: { flex: 1, fontSize: 17, writingDirection: 'ltr', textAlign: 'left', fontVariant: ['tabular-nums'] },
  stars: { minHeight: 48, justifyContent: 'center' },
});
