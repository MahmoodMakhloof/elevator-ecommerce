/**
 * «ظهور مميز» (growth item 8): feature me in one of my categories for N
 * months — wallet (instant; wallet currency only) or bank transfer + receipt
 * photo (an admin approves). Same flow as market-plan.tsx. While the feature
 * is off (`enabled: false`) the screen says so; the entry on the plan screen
 * is hidden then. Opened from the plan screen and from the activation push.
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
  EmptyState,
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
  useTheme,
} from '@montra/core';

const MONTHS = [1, 3, 6, 12];

export default function TraderMarketFeaturedScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: plan, error, loading, refreshing, refresh, reload } = useApi(() => marketApi.traderFeatured(), []);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !plan) return <Loading />;
  if (error || !plan) return <ErrorState error={error} onRetry={reload} />;

  const title = <Stack.Screen options={{ title: t('trader.screens.marketFeatured') }} />;
  if (!plan.enabled) {
    return (
      <Screen>
        {title}
        <EmptyState icon="star-outline" title={t('trader.screens.marketFeatured')} message={t('trader.featured.off')} />
      </Screen>
    );
  }

  const cur = plan.currency ?? '';
  const money = (v: number, c = cur) => formatMoney(v, c, plan.currencyDecimals, locale);
  const name = (c: { name: string; nameAr: string | null }) => (locale === 'ar' ? c.nameAr || c.name : c.name);
  const selected = plan.categories.find((c) => c.id === categoryId) ?? plan.categories.find((c) => c.monthlyPrice != null && c.available) ?? null;
  const catName = (id: string) => {
    const c = plan.categories.find((x) => x.id === id);
    return c ? name(c) : '';
  };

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
    selected &&
    run(method, async () => {
      const r = await marketApi.buyFeatured({ categoryId: selected.id, months, method });
      toast.success(r.placement.status === 'ACTIVE' ? t('trader.featured.activated') : t('trader.plan.bankTitle'));
    });

  const attach = async (id: string) => {
    const res = await pickImages(1);
    if (res.status !== 'picked') return;
    await run(
      id,
      async () => {
        const file = await compressImage(res.images[0], 'document');
        const { url } = await marketApi.uploadReceipt(file);
        await marketApi.submitFeaturedReceipt(id, url);
      },
      t('trader.plan.receiptSent'),
    );
  };

  const bank = plan.bankDetails ? Object.entries(plan.bankDetails).filter(([, v]) => !!v) : [];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <View style={styles.gap}>
        <Text>{t('trader.featured.intro')}</Text>
        {!plan.categories.length ? <Text tone="muted">{t('trader.featured.noCategories')}</Text> : null}
        {plan.categories.length ? <SectionHeader title={t('trader.featured.category')} /> : null}
        {plan.categories.map((c) => {
          const disabled = c.monthlyPrice == null || !c.available;
          const active = selected?.id === c.id;
          return (
            <Card
              key={c.id}
              onPress={disabled ? undefined : () => setCategoryId(c.id)}
              accessibilityLabel={name(c)}
              style={active ? { borderColor: theme.colors.action, borderWidth: 2 } : disabled ? { opacity: 0.6 } : undefined}
            >
              <View style={styles.gapSm}>
                <Text variant="bodyStrong">{name(c)}</Text>
                <Text variant="small" tone="muted">
                  {c.featuredUntil
                    ? t('trader.featured.until', { date: formatDate(c.featuredUntil, locale) })
                    : c.monthlyPrice == null
                      ? t('trader.featured.noPrice')
                      : !c.available
                        ? t('trader.featured.full')
                        : t('trader.featured.price', { price: money(c.monthlyPrice) })}
                </Text>
              </View>
            </Card>
          );
        })}

        {selected && selected.monthlyPrice != null && selected.available && plan.methods ? (
          <Card>
            <View style={styles.gap}>
              <Text variant="label">{t('trader.plan.months')}</Text>
              <View style={styles.wrap}>
                {MONTHS.map((m) => (
                  <Chip key={m} label={t('trader.plan.monthsValue', { count: m })} selected={months === m} onPress={() => setMonths(m)} />
                ))}
              </View>
              <Text variant="bodyStrong">{t('trader.plan.total', { amount: money(selected.monthlyPrice * months) })}</Text>
              {plan.methods.wallet ? (
                <>
                  <Button label={t('trader.plan.payWallet')} variant="electric" loading={busy === 'WALLET'} onPress={() => void pay('WALLET')} />
                  <Text variant="small" tone="muted">
                    {t('trader.plan.walletBalance', { amount: formatMoney(plan.walletBalance ?? 0, plan.walletCurrency ?? '', 2, locale) })}
                  </Text>
                </>
              ) : null}
              <Button label={t('trader.plan.payBank')} variant="outline" loading={busy === 'BANK_TRANSFER'} onPress={() => void pay('BANK_TRANSFER')} />
            </View>
          </Card>
        ) : null}

        {plan.history?.length ? <SectionHeader title={t('trader.plan.history')} /> : null}
        {(plan.history ?? []).map((s) => (
          <Card key={s.id}>
            <View style={styles.gapSm}>
              <View style={styles.row}>
                <Text variant="bodyStrong" style={styles.flex}>
                  {catName(s.categoryId)} · {s.method === 'ADMIN' ? t('trader.featured.byMontra') : money(s.amount, s.currency)} ·{' '}
                  {t('trader.plan.monthsValue', { count: s.months })}
                </Text>
                <Badge label={t(`trader.plan.status.${s.status}`)} tone={s.status === 'ACTIVE' ? 'success' : s.status === 'REJECTED' ? 'danger' : 'neutral'} />
              </View>
              <Text variant="small" tone="muted">
                {s.referenceCode} · {formatDate(s.createdAt, locale)}
                {s.status === 'ACTIVE' && s.endsAt ? ` · ${t('trader.featured.until', { date: formatDate(s.endsAt, locale) })}` : ''}
              </Text>
              {s.status === 'REJECTED' && s.rejectionReason ? (
                <Text variant="small" tone="danger">
                  {t('trader.plan.rejected', { reason: s.rejectionReason })}
                </Text>
              ) : null}
              {(s.status === 'PENDING' || s.status === 'RECEIPT_SUBMITTED') && s.method === 'BANK_TRANSFER' ? (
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
                  <Button label={t('trader.plan.cancel')} size="sm" variant="ghost" onPress={() => void run(s.id, () => marketApi.cancelFeatured(s.id))} />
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
