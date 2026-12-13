/**
 * OWNER: agent "business-trader" — One market request (marks seen) with the offer form: prices per line (a single-part request is one line), agent, origin, warranty, delivery, note; withdraw; decline.
 * COMPLETE-MARKET: usage meter + 402 upsell (profit switch), see trader/market-plan.tsx.
 * Params: `id` part request id (also opened from push 'trader-request' via src/lib/notificationRoutes.ts)
 *
 * Opening the request (GET /trader/market/requests/:id) marks it seen server-side.
 * Send/update = PUT …/offer, withdraw = DELETE …/offer, «غير متوفر» = POST …/decline.
 * v10: «غير متوفر» asks why (OUT_OF_STOCK / NOT_MY_CATEGORY / PRICE_UNKNOWN / OTHER + note);
 * «هل تمت الصفقة؟» card + sheet when a customer took my number (`contacted=1` from the
 * list, `deal=1` from the push / notice, which also opens the sheet once).
 */

import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable } from 'react-native';
import {
  Button,
  Card,
  DECLINE_REASONS,
  DetailSkeleton,
  ErrorState,
  formatMoney,
  isApiError,
  marketApi,
  Price,
  Screen,
  SuccessPop,
  Text,
  toast,
  useApi,
  useCountUp,
  useI18n,
  useReducedMotion,
  useTheme,
  type DeclineReason,
  type TraderDealReport,
} from '@montra/core';
import { ReasonSheet } from '../../../src/features/trader/shared/ReasonSheet';
import { TraderDealCard, TraderDealSheet } from '../../../src/features/trader/market/TraderDeal';
import { space } from '../../../src/features/business/dense/tokens';
import { RequestDetails } from '../../../src/features/trader/market/RequestDetails';
import { RequestBatchSection, RequestCatalogCard } from '../../../src/features/trader/market/BatchAndCatalog';
import { OfferForm } from '../../../src/features/trader/market/OfferForm';
import { buildOffer, initialState, offerTotal, requestLinesOf, type OfferErrors, type OfferFormState } from '../../../src/features/trader/market/offerFormState';
import { UsageMeter } from '../../../src/features/trader/market/UsageMeter';
import { confirmAction } from '../../../src/features/trader/shared/confirm';
import { ReportButton } from '../../../src/features/reports/ReportButton';
import { actionErrorMessage, isConflict } from '../../../src/features/trader/shared/errors';

export default function TraderRequestScreen() {
  const { id, deal, contacted } = useLocalSearchParams<{ id: string; deal?: string; contacted?: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: request, error, loading, refreshing, refresh, reload } = useApi(() => marketApi.traderGetRequest(String(id)), [id], {
    enabled: !!id,
  });
  const [form, setForm] = useState<OfferFormState | null>(null);
  const [errors, setErrors] = useState<OfferErrors>({});
  // Why the last send failed; stays visible (a toast vanishes) until the next attempt.
  const [sendError, setSendError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'send' | 'withdraw' | 'decline' | null>(null);
  // v7 motion (visual only): the animated total and the «تم الإرسال» moment.
  const [sent, setSent] = useState(false);
  const reduced = useReducedMotion();
  const rawTotal = request && form ? offerTotal(form, requestLinesOf(request), request.country.currencyDecimals) : 0;
  const animatedTotal = useCountUp(rawTotal, 400);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [dealOpen, setDealOpen] = useState(false);
  const [dealAnswer, setDealAnswer] = useState<TraderDealReport | null>(null);
  const dealAsked = useRef(false);
  // The push / notice «هل تمت الصفقة؟» opens the sheet once the offer is loaded.
  useEffect(() => {
    if (deal === '1' && request?.myOffer && !dealAsked.current) {
      dealAsked.current = true;
      setDealOpen(true);
    }
  }, [deal, request?.myOffer]);

  // Fill the form for a new request or when my offer changed server-side —
  // not on every pull-to-refresh, which would wipe what the trader is typing.
  const offerKey = `${request?.id}:${request?.myOffer?.id ?? ''}:${request?.myOffer?.status ?? ''}`;
  useEffect(() => {
    if (request) {
      setForm(initialState(request));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerKey]);

  const title = <Stack.Screen options={{ title: t('trader.screens.request') }} />;
  if (loading) return <Screen padded={false}>{title}<DetailSkeleton /></Screen>;
  if (error || !request || !form) {
    return (
      <Screen padded={false}>
        {title}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const open = request.status === 'OPEN' && new Date(request.expiresAt).getTime() > Date.now();
  const hasOffer = request.myOffer?.status === 'ACTIVE';

  const backToInbox = () => (router.canGoBack() ? router.back() : router.replace('/(trader)/inbox'));

  const send = async () => {
    const built = buildOffer(form, request.country.currency, request.country.currencyDecimals, t, Date.now(), requestLinesOf(request), {
      proAllowed: request.proPriceAllowed === true,
    });
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    setErrors({});
    setSendError(null);
    setBusy('send');
    try {
      await marketApi.submitOffer(request.id, built.input);
      toast.success(hasOffer ? t('trader.offer.updated') : t('trader.offer.sent'));
      // v7 motion: «تم الإرسال» pops where the button was, then back to the inbox (at once with reduce motion).
      setSent(true);
      setTimeout(backToInbox, reduced ? 0 : 750);
    } catch (err) {
      // Profit switch: monthly quota of new offers used up → upsell (plan / subscription screen).
      if (isApiError(err) && err.status === 402) {
        toast.error(t('trader.plan.quotaTitle'));
        router.push('/trader/market-plan');
        return;
      }
      const reason = actionErrorMessage(err, t);
      setSendError(reason);
      toast.error(reason);
      if (isConflict(err)) void reload();
    } finally {
      setBusy(null);
    }
  };

  const withdraw = async () => {
    const ok = await confirmAction({
      title: t('trader.offer.withdrawConfirm'),
      message: t('trader.offer.withdrawConfirmBody'),
      confirmLabel: t('trader.offer.withdraw'),
      destructive: true,
    });
    if (!ok) return;
    setBusy('withdraw');
    try {
      await marketApi.withdrawOffer(request.id);
      toast.success(t('trader.offer.withdrawn'));
      backToInbox();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  // «غير متوفر»: why (optional analytics for supply), then hide it and stop reminders.
  const decline = async (reason: DeclineReason | null, note: string) => {
    if (!reason) return;
    setBusy('decline');
    try {
      await marketApi.declineRequest(request.id, { reason, ...(note ? { note: note.slice(0, 500) } : {}) });
      toast.success(t('trader.offer.declined'));
      setDeclineOpen(false);
      backToInbox();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const lines = requestLinesOf(request);
  const total = offerTotal(form, lines, request.country.currencyDecimals);
  const shownTotal = animatedTotal;

  // One primary action in the thumb zone: the total (the screen's hero number) and «أرسل العرض».
  const footer = open ? (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s12, marginBottom: space.s12 }}>
        <View style={{ flex: 1, gap: space.s4 }}>
          <Text variant="small" tone="muted">
            {t('trader.offer.totalLabel')}
          </Text>
        </View>
        {/* v7 motion: the total glides to each new value as line prices change (the label reads the final value). */}
        <Price
          amount={shownTotal}
          currency={request.country.currency}
          decimals={request.country.currencyDecimals}
          variant="title"
          accessibilityLiveRegion="polite"
          accessibilityLabel={formatMoney(total, request.country.currency, request.country.currencyDecimals, locale)}
          currencyStyle={{ fontSize: 12 }}
        />
      </View>
      <Text variant="small" tone="muted" style={{ marginBottom: space.s8 }}>
        {t('trader.offer.reassure')}
      </Text>
      {sent ? (
        <SuccessPop />
      ) : (
        <Button
          label={hasOffer ? t('trader.offer.updateOffer') : t('trader.offer.sendOfferToCustomer')}
          icon="send"
          variant="electric"
          size="lg"
          fullWidth
          loading={busy === 'send'}
          disabled={busy !== null && busy !== 'send'}
          onPress={() => void send()}
        />
      )}
    </View>
  ) : undefined;

  // Secondary (withdraw / «غير متوفر») stays a quiet text action under the form.
  const secondary = open ? (
    <Pressable
      onPress={() => (hasOffer ? void withdraw() : setDeclineOpen(true))}
      disabled={busy !== null}
      accessibilityRole="button"
      accessibilityLabel={hasOffer ? t('trader.offer.withdraw') : t('trader.offer.decline')}
      accessibilityState={{ disabled: busy !== null, busy: busy === 'withdraw' || busy === 'decline' }}
      style={{ minHeight: 48, flexDirection: 'row', gap: space.s8, alignItems: 'center', justifyContent: 'center' }}
    >
      {busy === 'withdraw' || busy === 'decline' ? (
        <ActivityIndicator size="small" color={hasOffer ? theme.colors.danger : theme.colors.actionText} />
      ) : null}
      <Text variant="label" tone={hasOffer ? 'danger' : 'link'}>
        {hasOffer ? t('trader.offer.withdraw') : t('trader.offer.decline')}
      </Text>
    </Pressable>
  ) : null;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()} footer={footer}>
      <Stack.Screen options={{ title: request.title || t('trader.screens.request') }} />
      {request.myOffer && (deal === '1' || contacted === '1' || request.myOffer.contacted) ? (
        <TraderDealCard answer={dealAnswer} onPress={() => setDealOpen(true)} />
      ) : null}
      {/* v11: batch chip + sibling parts this trader also got; catalog card + customer note. */}
      {request.managed ? (
        <Card>
          <View style={{ gap: theme.spacing.sm }}>
            <Text variant="bodyStrong">{t('common.chat.managedRequest')}</Text>
            <Text tone="muted">{t('common.chat.managedHint')}</Text>
            <Button
              label={request.thread && request.thread.unread > 0 ? t('common.chat.openUnread', { n: String(request.thread.unread) }) : request.thread ? t('common.chat.open') : t('common.chat.title')}
              icon="chatbubble-ellipses-outline"
              variant="outline"
              fullWidth
              onPress={() => (request.thread ? router.push({ pathname: '/trader/chat/[id]', params: { id: request.thread.id } }) : router.push('/trader/chat'))}
            />
          </View>
        </Card>
      ) : null}
      <RequestBatchSection request={request} />
      <RequestCatalogCard request={request} />
      <RequestDetails request={request} />
      {open ? (
        <View style={{ gap: theme.spacing.sm }}>
          {/* «استخدمت ٧ من ٢٠ عرضًا هذا الشهر» — only when the profit switch is on. */}
          {!hasOffer ? <UsageMeter /> : null}
          <OfferForm request={request} state={form} onChange={setForm} errors={errors} />
          {Object.keys(errors).length ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {t('common.states.fixFields')}
            </Text>
          ) : null}
          {sendError ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {sendError}
            </Text>
          ) : null}
          {request.myOffer?.status === 'ACTIVE' ? (
            <Text variant="small">
              {t('trader.offer.priceChangeHint')}
              {request.myOffer.previousMinPrice != null
                ? ` ${t('trader.offer.previousPrice', {
                    price: formatMoney(request.myOffer.previousMinPrice, request.myOffer.currency, request.country.currencyDecimals, locale),
                  })}`
                : ''}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={{ padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.muted }}>
          <Text variant="body">{t('trader.request.closed')}</Text>
        </View>
      )}
      {secondary}
      <ReportButton requestId={request.id} />
      <ReasonSheet<DeclineReason>
        visible={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title={t('seller.decline.title')}
        hint={t('seller.decline.hint')}
        reasons={DECLINE_REASONS.map((r) => ({ key: r, label: t(`seller.decline.reasons.${r}`) }))}
        notesRequiredFor="OTHER"
        notesLabel={t('seller.decline.note')}
        notesPlaceholder={t('seller.decline.notePlaceholder')}
        submitLabel={t('seller.decline.confirm')}
        onSubmit={decline}
      />
      {request.myOffer ? (
        <TraderDealSheet
          visible={dealOpen}
          onClose={() => setDealOpen(false)}
          offerId={request.myOffer.id}
          currency={request.country.currency}
          decimals={request.country.currencyDecimals}
          title={request.title}
          onAnswered={setDealAnswer}
        />
      ) : null}
    </Screen>
  );
}
