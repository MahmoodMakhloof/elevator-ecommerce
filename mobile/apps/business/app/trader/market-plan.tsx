/**
 * COMPLETE-MARKET — the trader's open-market plan (profit switch `market.phase`):
 * usage meter, subscription price for my country, months, pay from the wallet
 * (instant, wallet currency only) or by bank transfer + receipt photo
 * (POST /upload/receipt, then …/receipt; an admin approves), payment history.
 * Same flow as the provider subscription screen (provider/subscription.tsx).
 * Opened from the usage meter, the 402 MARKET_QUOTA_EXCEEDED upsell and More.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  CopyButton,
  ErrorState,
  Loading,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  compressImage,
  formatDate,
  formatMoney,
  marketApi,
  pickImages,
  toast,
  useApi,
  useI18n,
} from '@montra/core';
import { UsageMeter } from '../../src/features/trader/market/UsageMeter';

const MONTHS = [1, 3, 6, 12];

export default function TraderMarketPlanScreen() {
  const { t, locale } = useI18n();
  const { data: plan, error, loading, refreshing, refresh, reload } = useApi(() => marketApi.traderPlan(), []);
  // «ظهور مميز»: the entry shows only while the feature is on.
  const { data: featured } = useApi(() => marketApi.traderFeatured().catch(() => ({ enabled: false as const })), []);
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !plan) return <Loading />;
  if (error || !plan) return <ErrorState error={error} onRetry={reload} />;

  const cur = plan.currency ?? '';
  const money = (v: number) => formatMoney(v, cur, plan.currencyDecimals, locale);
  const total = plan.monthlyPrice != null ? plan.monthlyPrice * months : 0;

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('trader.plan.failed')));
    } finally {
      setBusy(null);
    }
  };

  const pay = (method: 'WALLET' | 'BANK_TRANSFER') =>
    run(method, async () => {
      const r = await marketApi.subscribeMarket({ months, method });
      toast.success(r.subscription.status === 'ACTIVE' ? t('trader.plan.activated') : t('trader.plan.bankTitle'));
    });

  const attach = async (subId: string) => {
    const res = await pickImages(1);
    if (res.status !== 'picked') return;
    await run(
      subId,
      async () => {
        const file = await compressImage(res.images[0], 'document');
        const { url } = await marketApi.uploadReceipt(file);
        await marketApi.submitMarketReceipt(subId, url);
      },
      t('trader.plan.receiptSent'),
    );
  };

  const bank = plan.bankDetails ? Object.entries(plan.bankDetails).filter(([, v]) => !!v) : [];
  const u = plan.usage;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('trader.screens.marketPlan') }} />
      <View style={styles.gap}>
        <Text>{t('trader.plan.intro')}</Text>
        {plan.isFoundingTrader ? <Badge label={t('trader.plan.founding')} tone="success" /> : null}
        <UsageMeter />
        {featured?.enabled ? (
          <Button label={t('trader.featured.entry')} variant="outline" icon="star-outline" onPress={() => router.push('/trader/market-featured')} />
        ) : null}
        {u.subscribedUntil && u.tier === 'SUBSCRIBED' ? (
          <Badge label={t('trader.plan.subscribedUntil', { date: formatDate(u.subscribedUntil, locale) })} tone="success" />
        ) : plan.phase !== 'OPEN' && u.tier === 'FREE' ? (
          <Text tone="muted">{t('trader.plan.free', { count: plan.freeOffersPerMonth })}</Text>
        ) : null}

        {plan.phase === 'OPEN' ? (
          <Text tone="muted">{t('trader.plan.off')}</Text>
        ) : !plan.available ? (
          <Text tone="muted">{t('trader.plan.notAvailable')}</Text>
        ) : (
          <Card>
            <View style={styles.gap}>
              <Text variant="heading">{t('trader.plan.price', { price: money(plan.monthlyPrice ?? 0) })}</Text>
              <Text variant="label">{t('trader.plan.months')}</Text>
              <View style={styles.wrap}>
                {MONTHS.map((m) => (
                  <Chip key={m} label={t('trader.plan.monthsValue', { count: m })} selected={months === m} onPress={() => setMonths(m)} />
                ))}
              </View>
              <Text variant="bodyStrong">{t('trader.plan.total', { amount: money(total) })}</Text>
              {plan.methods.wallet ? (
                <>
                  <Button label={t('trader.plan.payWallet')} variant="electric" loading={busy === 'WALLET'} onPress={() => void pay('WALLET')} />
                  <Text variant="small" tone="muted">
                    {t('trader.plan.walletBalance', { amount: formatMoney(plan.walletBalance ?? 0, plan.walletCurrency ?? 'EGP', 2, locale) })}
                  </Text>
                </>
              ) : null}
              <Button label={t('trader.plan.payBank')} variant="outline" loading={busy === 'BANK_TRANSFER'} onPress={() => void pay('BANK_TRANSFER')} />
            </View>
          </Card>
        )}

        {plan.history?.length ? <SectionHeader title={t('trader.plan.history')} /> : null}
        {(plan.history ?? []).map((s) => (
          <Card key={s.id}>
            <View style={styles.gapSm}>
              <View style={styles.row}>
                <Text variant="bodyStrong" style={styles.flex}>
                  {formatMoney(s.amount, s.currency, plan.currencyDecimals, locale)} · {t('trader.plan.monthsValue', { count: s.months })}
                </Text>
                <Badge label={t(`trader.plan.status.${s.status}`)} tone={s.status === 'ACTIVE' ? 'success' : s.status === 'REJECTED' ? 'danger' : 'neutral'} />
              </View>
              <Text variant="small" tone="muted">
                {s.referenceCode} · {formatDate(s.createdAt, locale)}
              </Text>
              {s.status === 'REJECTED' && s.rejectionReason ? (
                <Text variant="small" tone="danger">
                  {t('trader.plan.rejected', { reason: s.rejectionReason })}
                </Text>
              ) : null}
              {s.status === 'PENDING' || s.status === 'RECEIPT_SUBMITTED' ? (
                <View style={styles.gapSm}>
                  <Text variant="small">{t('trader.plan.bankTitle')}</Text>
                  {bank.map(([k, v]) => (
                    <View key={k} style={styles.row}>
                      <Text variant="small" style={styles.flex} selectable>
                        {String(v)}
                      </Text>
                      <CopyButton value={String(v)} label={String(v)} />
                    </View>
                  ))}
                  <Text variant="small" tone="muted">
                    {t('trader.plan.reference', { code: s.referenceCode })}
                  </Text>
                  <Button label={t('trader.plan.uploadReceipt')} size="sm" icon="camera-outline" loading={busy === s.id} onPress={() => void attach(s.id)} />
                  <Button label={t('trader.plan.cancel')} size="sm" variant="ghost" onPress={() => void run(s.id, () => marketApi.cancelMarketSubscription(s.id))} />
                </View>
              ) : null}
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  gapSm: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
