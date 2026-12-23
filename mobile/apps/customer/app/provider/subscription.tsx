/**
 * OWNER: agent "PROVIDERS". Phase 2 subscription (GET/POST /provider/subscription):
 * price for my country, months, pay from the wallet (instant, wallet currency
 * only) or by bank transfer + receipt photo (POST /upload/receipt, then
 * …/receipt; finance approves). History of payments with their status.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  CopyButton,
  ErrorState,
  DetailSkeleton, Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  compressImage,
  formatDate,
  formatMoney,
  pickImages,
  servicesApi,
  toast,
  useApi,
  useI18n,
} from '@montra/core';
import { signedInOnly } from '../../src/components/signedInOnly';

const MONTHS = [1, 3, 6, 12];

function ProviderSubscriptionScreen() {
  const { t, locale } = useI18n();
  const { data: plan, error, loading, refreshing, refresh, reload } = useApi((signal) => servicesApi.subscriptionPlan(signal), []);
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !plan) return <DetailSkeleton />;
  if (error || !plan) return <ErrorState error={error} onRetry={reload} />;

  const cur = plan.currency ?? '';
  const money = (v: string | number) => formatMoney(v, cur, plan.currencyDecimals, locale);
  const total = plan.monthlyPrice != null ? plan.monthlyPrice * months : 0;

  const pay = async (method: 'WALLET' | 'BANK_TRANSFER') => {
    setBusy(method);
    try {
      const r = await servicesApi.subscribe({ months, method });
      toast.success(r.subscription.status === 'ACTIVE' ? t('provider.subscription.activated') : t('provider.subscription.bankTitle'));
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.subscription.failed')));
    } finally {
      setBusy(null);
    }
  };

  const attach = async (subId: string) => {
    const res = await pickImages(1);
    if (res.status !== 'picked') return;
    setBusy(subId);
    try {
      const file = await compressImage(res.images[0], 'document');
      const { url } = await servicesApi.uploadReceipt(file);
      await servicesApi.attachReceipt(subId, url);
      toast.success(t('provider.subscription.receiptSent'));
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.subscription.failed')));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (subId: string) => {
    setBusy(subId);
    try {
      await servicesApi.cancelSubscription(subId);
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.subscription.failed')));
    } finally {
      setBusy(null);
    }
  };

  const bank = plan.bankDetails ? Object.entries(plan.bankDetails).filter(([, v]) => !!v) : [];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('provider.screens.subscription') }} />
      <View style={styles.gap}>
        <Text>{t('provider.subscription.intro')}</Text>
        {plan.subscribedUntil && plan.tier !== 'FREE' ? (
          <Badge label={t('provider.subscription.current', { date: formatDate(plan.subscribedUntil, locale) })} tone="success" />
        ) : plan.phase !== 'OPEN' ? (
          <Text tone="muted">{t('provider.subscription.free', { count: plan.freeJobsPerMonth })}</Text>
        ) : null}

        {plan.phase === 'OPEN' ? (
          <Text tone="muted">{t('provider.subscription.off')}</Text>
        ) : !plan.available ? (
          <Text tone="muted">{t('provider.subscription.notAvailable')}</Text>
        ) : (
          <Card>
            <View style={styles.gap}>
              <Text variant="heading">{t('provider.subscription.price', { price: money(plan.monthlyPrice ?? 0) })}</Text>
              <Text variant="label">{t('provider.subscription.months')}</Text>
              <View style={styles.wrap}>
                {MONTHS.map((m) => (
                  <Chip key={m} label={t('provider.subscription.monthsValue', { count: m })} selected={months === m} onPress={() => setMonths(m)} />
                ))}
              </View>
              <Text variant="bodyStrong">{t('provider.subscription.total', { amount: money(total) })}</Text>
              {plan.methods.wallet ? (
                <>
                  <Button label={t('provider.subscription.payWallet')} variant="electric" loading={busy === 'WALLET'} onPress={() => void pay('WALLET')} />
                  <Text variant="small" tone="muted">
                    {t('provider.subscription.walletBalance', { amount: formatMoney(plan.walletBalance, plan.walletCurrency, 2, locale) })}
                  </Text>
                </>
              ) : null}
              <Button label={t('provider.subscription.payBank')} variant="outline" loading={busy === 'BANK_TRANSFER'} onPress={() => void pay('BANK_TRANSFER')} />
            </View>
          </Card>
        )}

        {plan.history.length ? <SectionHeader title={t('provider.subscription.history')} /> : null}
        {plan.history.map((s) => (
          <Card key={s.id}>
            <View style={styles.gapSm}>
              <View style={styles.row}>
                <Text variant="bodyStrong" style={styles.flex}>
                  {formatMoney(s.amount, s.currency, plan.currencyDecimals, locale)} · {t('provider.subscription.monthsValue', { count: s.months })}
                </Text>
                <Badge label={t(`provider.subscription.status.${s.status}`)} tone={s.status === 'ACTIVE' ? 'success' : s.status === 'REJECTED' ? 'danger' : 'neutral'} />
              </View>
              <Text variant="small" tone="muted">
                {s.referenceCode} · {formatDate(s.createdAt, locale)}
              </Text>
              {s.status === 'REJECTED' && s.rejectionReason ? (
                <Text variant="small" tone="danger">
                  {t('provider.subscription.rejected', { reason: s.rejectionReason })}
                </Text>
              ) : null}
              {s.status === 'PENDING' || s.status === 'RECEIPT_SUBMITTED' ? (
                <View style={styles.gapSm}>
                  <Text variant="small">{t('provider.subscription.bankTitle')}</Text>
                  {bank.map(([k, v]) => (
                    <View key={k} style={styles.row}>
                      <Text variant="small" style={styles.flex} selectable>
                        {String(v)}
                      </Text>
                      <CopyButton value={String(v)} label={String(v)} />
                    </View>
                  ))}
                  <Text variant="small" tone="muted">
                    {t('provider.subscription.reference', { code: s.referenceCode })}
                  </Text>
                  <Button label={t('provider.subscription.uploadReceipt')} size="sm" icon="camera-outline" loading={busy === s.id} onPress={() => void attach(s.id)} />
                  <Button label={t('provider.subscription.cancel')} size="sm" variant="ghost" onPress={() => void cancel(s.id)} />
                </View>
              ) : null}
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

export default signedInOnly('provider.screens.subscription', ProviderSubscriptionScreen);

const styles = StyleSheet.create({
  gap: { gap: 12 },
  gapSm: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
