/**
 * «فني فوري» (INSTANT dispatch): the customer's live stepper on his job screen.
 * searching → technician assigned → on the way → arrival confirmed → report →
 * paid → rate. Polls GET /service-jobs/:id/instant every 5 s while not final.
 * Payment is direct to the technician (cash / transfer): the customer only
 * confirms what he paid and may object inside the dispute window. Never shows a
 * commission or any internal field.
 */

import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { Avatar, Badge, Button, Card, Chip, Input, Stars, Text, apiErrorMessage, compressImage, formatMoney, normalizeDigits, pickImages, servicesApi, toast, useApi, useI18n, usePolling } from '@montra/core';
import { RateBox } from './RateBox';
import { TrustBadges } from './ContractKit';
import { DisputeBox } from './DisputeBox';

export const INSTANT_FINAL: servicesApi.InstantStage[] = ['PAID', 'SETTLED', 'CANCELLED', 'EXPIRED', 'FELL_BACK'];
const STEPS: servicesApi.InstantStage[] = ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'REPORTED', 'PAID'];

/** The technician's visit report (read-only); shared by the customer and technician screens. */
export function InstantReportCard({ report, decimals }: { report: servicesApi.InstantReport; decimals: number }) {
  const { t, locale } = useI18n();
  const m = (n: number) => formatMoney(n, report.currency, decimals, locale);
  return (
    <Card style={styles.gap}>
      <Text variant="label" accessibilityRole="header">{t('services.instant.report.title')}</Text>
      <Text>{report.findings}</Text>
      {report.workDone ? <Text tone="muted">{t('services.instant.report.workDone')}{report.workDone}</Text> : null}
      {report.recommendations ? <Text tone="muted">{t('services.instant.report.recommendations')}{report.recommendations}</Text> : null}
      {report.parts.map((p, i) => (
        <View key={`${p.name}-${i}`} style={styles.between}>
          <Text tone="muted" style={styles.flex}>{`${p.name} × ${p.qty}`}</Text>
          <Text>{m(p.qty * p.unitPrice)}</Text>
        </View>
      ))}
      {report.labour > 0 ? (
        <View style={styles.between}>
          <Text tone="muted">{t('services.instant.report.labour')}</Text>
          <Text>{m(report.labour)}</Text>
        </View>
      ) : null}
      {report.visitFee > 0 ? (
        <View style={styles.between}>
          <Text tone="muted">{t('services.instant.report.visitFee')}</Text>
          <Text>{m(report.visitFee)}</Text>
        </View>
      ) : null}
      <View style={styles.between}>
        <Text variant="label">{t('services.instant.report.total')}</Text>
        <Text variant="label">{m(report.total)}</Text>
      </View>
    </Card>
  );
}

export function InstantStepper({ jobId, decimals, initial, onFellBack }: { jobId: string; decimals: number; initial?: servicesApi.InstantView; onFellBack?: () => void }) {
  const { t, locale } = useI18n();
  const { data: v, refresh, reload, error } = useApi((signal) => servicesApi.instantView(jobId, signal), [jobId], {});
  const view = v ?? initial ?? null;
  const final = !!view && INSTANT_FINAL.includes(view.state);
  usePolling(refresh, 5_000, !final);
  const [busy, setBusy] = useState<string | null>(null);
  const [method, setMethod] = useState<servicesApi.DirectPayMethod>('CASH');
  const [amount, setAmount] = useState('');
  const [montraMethod, setMontraMethod] = useState<servicesApi.MontraPayMethod>('WALLET');
  useEffect(() => {
    if (view?.report && !amount) setAmount(String(view.report.total));
  }, [view?.report, amount]);
  useEffect(() => {
    if (view?.state === 'FELL_BACK') onFellBack?.();
  }, [view?.state, onFellBack]);

  const act = useCallback(
    async (key: string, fn: () => Promise<unknown>, ok?: string) => {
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
    },
    [reload, t],
  );

  if (!view) return error ? <Text tone="danger" accessibilityRole="alert">{apiErrorMessage(error, t('services.instant.failed'))}</Text> : null;
  const idx = Math.max(0, STEPS.indexOf(view.state));
  const disputed = view.state === 'DISPUTED';
  const p = view.provider;
  const cancelled = view.state === 'CANCELLED' || view.state === 'EXPIRED';

  return (
    <View style={styles.gap}>
      {!cancelled && view.state !== 'FELL_BACK' && !disputed ? (
        <View style={styles.wrap} accessibilityRole="progressbar">
          {STEPS.map((s, i) => (
            <Badge key={s} label={t(`services.instant.steps.${s}`)} tone={i === idx ? 'primary' : i < idx ? 'success' : 'neutral'} />
          ))}
        </View>
      ) : null}

      {view.state === 'DISPATCHING' ? (
        <Card style={styles.gap}>
          <Text variant="title" center accessibilityRole="header">{t('services.instant.searching')}</Text>
          <Text tone="muted" center>{t('services.instant.searchingHint')}</Text>
        </Card>
      ) : null}
      {view.state === 'FELL_BACK' ? <Text tone="muted">{t('services.instant.fellBack')}</Text> : null}
      {view.state === 'EXPIRED' ? <Text tone="muted">{t('services.instant.expired')}</Text> : null}
      {view.state === 'CANCELLED' ? <Text tone="muted">{t('services.instant.cancelled')}</Text> : null}

      {p ? (
        <Card style={styles.gap}>
          <View style={styles.row}>
            <Avatar name={p.displayName} uri={p.logo} />
            <View style={styles.flex}>
              <Text variant="label" numberOfLines={1}>{p.displayName}</Text>
              {p.ratingCount > 0 ? <Stars rating={p.rating} size={14} /> : null}
            </View>
            {view.etaMinutes ? <Badge label={t('services.instant.eta', { minutes: view.etaMinutes })} tone="neutral" /> : null}
          </View>
          <TrustBadges trust={p.trust} />
          {p.phone || p.whatsappUrl ? (
            <View style={styles.row}>
              {p.phone ? <Button label={p.phone} variant="outline" size="sm" icon="call-outline" onPress={() => void Linking.openURL(`tel:${p.phone}`)} /> : null}
              {p.whatsappUrl ? <Button label={t('services.instant.whatsapp')} variant="outline" size="sm" icon="chatbubble-outline" onPress={() => void Linking.openURL(p.whatsappUrl as string)} /> : null}
            </View>
          ) : null}
        </Card>
      ) : null}

      {view.state === 'EN_ROUTE' ? <Text tone="muted">{t('services.instant.onTheWay')}</Text> : null}
      {view.can.confirmArrival ? (
        <Button
          label={t('services.instant.confirmArrival')}
          variant="electric"
          size="lg"
          fullWidth
          loading={busy === 'arrive'}
          disabled={busy !== null}
          onPress={() => void act('arrive', () => servicesApi.instantConfirmArrival(jobId), t('services.instant.arrivalConfirmed'))}
        />
      ) : null}
      {view.state === 'ARRIVED' ? <Text tone="muted">{t('services.instant.inspecting')}</Text> : null}

      {view.report ? <InstantReportCard report={view.report} decimals={decimals} /> : null}

      {view.can.confirmPayment ? (
        <Card style={styles.gap}>
          <Text variant="label" accessibilityRole="header">{t('services.instant.pay.title')}</Text>
          <Text tone="muted">{t('services.instant.pay.hint')}</Text>
          <View style={styles.wrap}>
            {(['CASH', 'TRANSFER_TO_TECH'] as servicesApi.DirectPayMethod[]).map((m) => (
              <Chip key={m} label={t(`services.instant.pay.${m}`)} selected={method === m} onPress={() => setMethod(m)} />
            ))}
          </View>
          <Input label={t('services.instant.pay.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" ltr />
          <Button
            label={t('services.instant.pay.confirm')}
            variant="electric"
            fullWidth
            loading={busy === 'pay'}
            disabled={busy !== null || !amount}
            onPress={() => {
              const n = Number(normalizeDigits(amount).replace(/,/g, ''));
              if (!Number.isFinite(n) || n < 0) return;
              void act('pay', () => servicesApi.instantConfirmPayment(jobId, { amountPaid: n, method }), t('services.instant.pay.done'));
            }}
          />
        </Card>
      ) : null}

      {view.can.pay && view.pay ? (
        <Card style={styles.gap}>
          <Text variant="label" accessibilityRole="header">{t('services.instant.montra.title', { amount: formatMoney(view.pay.amount, view.pay.currency ?? 'EGP', decimals, locale) })}</Text>
          <Text tone="muted">{t('services.instant.montra.hint')}</Text>
          {view.pay.charge?.status === 'RECEIPT_SUBMITTED' ? (
            <Text tone="muted" accessibilityLiveRegion="polite">{t('services.instant.montra.reviewing')}</Text>
          ) : (
            <>
              {view.pay.charge?.rejectionReason ? <Text tone="danger">{t('services.instant.montra.rejected', { reason: view.pay.charge.rejectionReason })}</Text> : null}
              <View style={styles.wrap}>
                {(['WALLET', 'BANK_TRANSFER'] as servicesApi.MontraPayMethod[]).map((m) => (
                  <Chip key={m} label={t(`services.instant.montra.${m}`)} selected={montraMethod === m} onPress={() => setMontraMethod(m)} />
                ))}
              </View>
              {montraMethod === 'WALLET' ? (
                <>
                  <Text tone="muted">{t('services.instant.montra.balance', { amount: formatMoney(view.pay.walletBalance, view.pay.currency ?? 'EGP', decimals, locale) })}</Text>
                  <Button
                    label={t('services.instant.montra.payWallet')}
                    variant="electric"
                    fullWidth
                    loading={busy === 'montra'}
                    disabled={busy !== null || view.pay.walletBalance < view.pay.amount}
                    onPress={() => void act('montra', () => servicesApi.instantPay(jobId, { method: 'WALLET' }), t('services.instant.montra.paid'))}
                  />
                  {view.pay.walletBalance < view.pay.amount ? <Text variant="caption" tone="muted">{t('services.instant.montra.lowBalance')}</Text> : null}
                </>
              ) : (
                <>
                  <Text tone="muted">{t('services.instant.montra.transferHint')}</Text>
                  {Object.values(view.pay.bankDetails ?? {}).filter(Boolean).map((x, i) => (
                    <Text key={i}>{String(x)}</Text>
                  ))}
                  {view.pay.charge?.referenceCode ? <Text variant="caption" tone="muted">{t('services.instant.montra.reference', { code: view.pay.charge.referenceCode })}</Text> : null}
                  <Button
                    label={t('services.instant.montra.uploadReceipt')}
                    icon="camera-outline"
                    variant="outline"
                    fullWidth
                    loading={busy === 'receipt'}
                    disabled={busy !== null}
                    onPress={() => {
                      void (async () => {
                        const res = await pickImages(1);
                        if (res.status !== 'picked') return;
                        await act(
                          'receipt',
                          async () => {
                            const file = await compressImage(res.images[0], 'document');
                            const { url } = await servicesApi.uploadReceipt(file);
                            await servicesApi.instantPay(jobId, { method: 'BANK_TRANSFER', proofImageUrl: url });
                          },
                          t('services.instant.montra.receiptSent'),
                        );
                      })();
                    }}
                  />
                </>
              )}
            </>
          )}
        </Card>
      ) : null}

      {disputed ? <Text tone="muted" accessibilityLiveRegion="polite">{t('services.instant.dispute.pending')}</Text> : null}
      {view.resolution && !disputed ? <Text tone="muted">{`${t(`services.instant.dispute.${view.resolution.resolution}`)}${view.resolution.note ? ` ${view.resolution.note}` : ''}`}</Text> : null}

      {view.state === 'PAID' ? (
        <Card style={styles.gap}>
          <Text variant="label">
            {t('services.instant.pay.completed')}
            {view.payment?.amountConfirmed != null ? ` · ${formatMoney(view.payment.amountConfirmed, view.payment.currency, decimals, locale)}` : ''}
          </Text>
          {view.review ? <RateBox rateableAt={view.review.rateableAt} myReview={view.review.mine} submit={(b) => servicesApi.instantReview(jobId, b)} onDone={() => void reload()} /> : null}
        </Card>
      ) : null}

      {view.can.dispute ? (
        <DisputeBox
          onSubmit={async (r) => {
            await servicesApi.instantDispute(jobId, r);
            await reload();
          }}
          hint={view.disputeUntil ? t('services.instant.dispute.until', { date: new Date(view.disputeUntil).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB') }) : undefined}
        />
      ) : null}
      {view.can.reassign ? (
        <Button label={t('services.instant.reassign')} variant="outline" fullWidth disabled={busy !== null} onPress={() => void act('reassign', () => servicesApi.instantReassign(jobId), t('services.instant.reassigned'))} />
      ) : null}
      {view.can.cancel ? (
        <Button
          label={t('services.instant.cancel')}
          variant="outline"
          fullWidth
          disabled={busy !== null}
          onPress={() =>
            Alert.alert(t('services.instant.cancelAsk'), undefined, [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('services.instant.cancel'), style: 'destructive', onPress: () => void act('cancel', () => servicesApi.instantCancel(jobId), t('services.instant.cancelled2')) },
            ])
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
});
