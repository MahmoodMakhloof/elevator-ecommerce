/**
 * «الأداء»: the trader portal home's numbers in the app (frontend-trader
 * components/dashboard/SupplierHome + FactoryHome), from the same endpoints and the same
 * pure logic (src/features/shared/performance/metrics.ts mirrors lib/dashboard-metrics.ts).
 * Period 7 / 30 / 90 / 365 days.
 *
 * Trader: GET /sub-orders/trader (+ DELIVERY_FAILED, merged like the portal) and
 * GET /supplier/listings → to prepare, out for delivery, delivered, sales at the trader's
 * own price, low stock, under review, the sales chart and the best sellers.
 * Factory: GET /cabin/manufacturer/orders/offered, /orders and /price-book → open offers,
 * in production, shipped, delivered, price-book completeness.
 * Reached from «الفلوس» (owner + ACCOUNTS: it shows money); other roles get no-permission.
 * v7 motion: numbers count up and bars grow in once (CountText / GrowIn; reduce motion → static).
 */

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  CountText,
  ErrorState,
  GrowIn,
  Icon,
  NoPermission,
  Screen,
  SegmentedTabs,
  SkeletonBox,
  Text,
  cabinApi,
  formatMoney,
  formatNumber,
  joinList,
  localizedName,
  relativeTime,
  traderApi,
  useApi,
  useI18n,
  useTheme,
  type IconName,
} from '@montra/core';
import { Surface } from '../../src/features/business/dense/Surface';
import { radii, space } from '../../src/features/business/dense/tokens';
import {
  PERIOD_OPTIONS,
  buildSalesSeries,
  lowStockListings,
  nearestDeadline,
  periodStart,
  priceBookCompleteness,
  summarizeSupplierOrders,
  topProducts,
  type HomeListing,
  type HomeSubOrder,
  type PeriodDays,
  type SalesPoint,
} from '../../src/features/shared/performance/metrics';
import { useBusinessMode } from '../../src/lib/mode';
import { canSeeMoney, useTeamRole } from '../../src/lib/teamRole';

type Tone = 'neutral' | 'warning' | 'danger' | 'success' | 'info' | 'primary';

export default function PerformanceRoute() {
  const { t } = useI18n();
  const mode = useBusinessMode();
  const { role } = useTeamRole();
  const [period, setPeriod] = useState<PeriodDays>(30);

  const body =
    role !== null && !canSeeMoney(role) ? (
      <NoPermission />
    ) : mode === 'factory' ? (
      <FactoryPerformance period={period} />
    ) : (
      <TraderPerformance period={period} />
    );

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('business.performance.title') }} />
      <SegmentedTabs<string>
        options={PERIOD_OPTIONS.map((d) => ({ key: String(d), label: t(`business.performance.periods.${d}`) }))}
        value={String(period)}
        onChange={(k) => setPeriod(Number(k) as PeriodDays)}
      />
      {body}
    </Screen>
  );
}

// ── trader ───────────────────────────────────────────────────────────────

async function loadSubOrders(signal: AbortSignal): Promise<HomeSubOrder[]> {
  void signal;
  const [all, failed] = await Promise.all([traderApi.listSubOrders(), traderApi.listSubOrders('DELIVERY_FAILED')]);
  const byId = new Map<string, HomeSubOrder>();
  for (const row of [...all, ...failed] as unknown as HomeSubOrder[]) byId.set(row.id, row);
  return [...byId.values()];
}

function TraderPerformance({ period }: { period: PeriodDays }) {
  const { t, locale } = useI18n();
  const orders = useApi((signal) => loadSubOrders(signal), []);
  const listings = useApi(async () => (await traderApi.listListings()) as unknown as HomeListing[], []);
  const money = (n: number) => formatMoney(n, cabinApi.PLATFORM_CURRENCY, null, locale);

  const summary = useMemo(() => (orders.data ? summarizeSupplierOrders(orders.data, period) : null), [orders.data, period]);
  const series = useMemo(() => (summary ? buildSalesSeries(summary.delivered, period) : null), [summary, period]);
  const best = useMemo(() => (summary ? topProducts(summary.delivered, 5) : []), [summary]);
  const lowStock = useMemo(() => (listings.data ? lowStockListings(listings.data) : []), [listings.data]);
  const underReview = listings.data?.filter((l) => l.status === 'PENDING_REVIEW').length ?? 0;
  const oldest = summary?.toShip[0];
  const periodName = t(`business.performance.periodNames.${period}`);

  if (orders.error && listings.error) return <ErrorState error={orders.error} onRetry={() => (orders.reload(), listings.reload())} />;

  return (
    <>
      <View style={styles.grid}>
        <Stat
          icon="cube-outline"
          label={t('business.performance.toShip')}
          value={summary ? formatNumber(summary.toShip.length) : null}
          tone={summary && summary.toShip.length > 0 ? 'warning' : 'neutral'}
          hint={oldest ? t('business.performance.toShipHint', { time: relativeTime(oldest.assignedAt ?? oldest.createdAt, t) }) : summary ? t('business.performance.toShipNone') : undefined}
          onPress={() => router.push('/trader/orders')}
          loading={orders.loading}
        />
        <Stat
          icon="car-outline"
          label={t('business.performance.inDelivery')}
          value={summary ? formatNumber(summary.inDeliveryCount) : null}
          tone="info"
          hint={t('business.performance.inDeliveryHint')}
          onPress={() => router.push('/trader/orders')}
          loading={orders.loading}
        />
        <Stat
          icon="checkmark-done-outline"
          label={t('business.performance.delivered')}
          value={summary ? formatNumber(summary.delivered.length) : null}
          tone="success"
          hint={periodName}
          loading={orders.loading}
        />
        <Stat
          icon="wallet-outline"
          label={t('business.performance.sales')}
          value={summary ? money(summary.sales) : null}
          tone="primary"
          hint={t('business.performance.salesHint')}
          loading={orders.loading}
        />
        <Stat
          icon="alert-circle-outline"
          label={t('business.performance.lowStock')}
          value={listings.data ? formatNumber(lowStock.length) : null}
          tone={lowStock.length > 0 ? 'danger' : 'neutral'}
          hint={t('business.performance.lowStockHint')}
          onPress={() => router.push('/(trader)/products')}
          loading={listings.loading}
        />
        <Stat
          icon="hourglass-outline"
          label={t('business.performance.underReview')}
          value={listings.data ? formatNumber(underReview) : null}
          tone={underReview > 0 ? 'info' : 'neutral'}
          hint={t('business.performance.underReviewHint')}
          onPress={() => router.push('/(trader)/products')}
          loading={listings.loading}
        />
      </View>

      <Surface style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          {t('business.performance.chartTitle')}
        </Text>
        <Text variant="small" tone="muted">
          {`${t('business.performance.chartHint')} · ${periodName}`}
        </Text>
        {orders.error ? (
          <ErrorState error={orders.error} onRetry={orders.reload} />
        ) : !series ? (
          <SkeletonBox height={160} />
        ) : (
          <SalesBars points={series.points} periodName={periodName} money={money} />
        )}
      </Surface>

      <Surface style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          {t('business.performance.topProducts')}
        </Text>
        {orders.loading ? (
          <SkeletonBox height={96} />
        ) : best.length === 0 ? (
          <Text variant="small" tone="muted">
            {t('business.performance.topProductsEmpty')}
          </Text>
        ) : (
          best.map((p, i) => (
            <ShareRow
              key={p.itemId}
              rank={i + 1}
              title={localizedName({ name: p.name, nameAr: p.nameAr }, locale)}
              value={money(p.amount)}
              hint={t('business.performance.unitsSold', { count: p.quantity })}
              share={best[0].amount > 0 ? p.amount / best[0].amount : 0}
            />
          ))
        )}
      </Surface>
    </>
  );
}

// ── factory ──────────────────────────────────────────────────────────────

const IN_PRODUCTION = ['CONFIRMED', 'PROCESSING'];

function FactoryPerformance({ period }: { period: PeriodDays }) {
  const { t } = useI18n();
  const offers = useApi((signal) => cabinApi.listOffers(signal), []);
  const orders = useApi((signal) => cabinApi.listOrders(undefined, signal), []);
  const priceBook = useApi((signal) => cabinApi.getPriceBook(signal), []);

  const deadline = offers.data ? nearestDeadline(offers.data) : null;
  const stats = useMemo(() => {
    if (!orders.data) return null;
    const since = periodStart(period).getTime();
    const time = (v: string | null | undefined) => (v ? new Date(v).getTime() : 0);
    return {
      inProduction: orders.data.filter((o) => IN_PRODUCTION.includes(o.status)).length,
      shipped: orders.data.filter((o) => o.status === 'SHIPPED').length,
      delivered: orders.data.filter((o) => o.status === 'DELIVERED' && time(o.deliveredAt ?? o.updatedAt ?? o.createdAt) >= since).length,
    };
  }, [orders.data, period]);
  const pricing = priceBook.data ? priceBookCompleteness(priceBook.data) : null;
  const pricingKnown = pricing !== null && pricing.total > 0;

  if (offers.error && orders.error) return <ErrorState error={orders.error} onRetry={() => (offers.reload(), orders.reload())} />;

  return (
    <View style={styles.grid}>
      <Stat
        icon="mail-unread-outline"
        label={t('business.performance.openOffers')}
        value={offers.data ? formatNumber(offers.data.length) : null}
        tone={offers.data && offers.data.length > 0 ? 'warning' : 'neutral'}
        hint={deadline ? t('business.performance.openOffersHint', { time: relativeTime(deadline, t) }) : offers.data ? t('business.performance.openOffersNone') : undefined}
        onPress={() => router.push('/factory/cabin-orders')}
        loading={offers.loading}
      />
      <Stat
        icon="construct-outline"
        label={t('business.performance.inProduction')}
        value={stats ? formatNumber(stats.inProduction) : null}
        tone="info"
        hint={t('business.performance.inProductionHint')}
        onPress={() => router.push('/factory/cabin-orders')}
        loading={orders.loading}
      />
      <Stat
        icon="car-outline"
        label={t('business.performance.shipped')}
        value={stats ? formatNumber(stats.shipped) : null}
        tone="info"
        hint={t('business.performance.shippedHint')}
        loading={orders.loading}
      />
      <Stat
        icon="checkmark-done-outline"
        label={t('business.performance.delivered')}
        value={stats ? formatNumber(stats.delivered) : null}
        tone="success"
        hint={t(`business.performance.periodNames.${period}`)}
        loading={orders.loading}
      />
      <Stat
        icon="pricetags-outline"
        label={t('business.performance.pricing')}
        value={pricingKnown ? `${Math.round((pricing!.priced / pricing!.total) * 100)}%` : priceBook.data ? '—' : null}
        tone={pricingKnown && pricing!.priced < pricing!.total ? 'warning' : 'neutral'}
        hint={pricingKnown ? t('business.performance.pricingHint', { priced: pricing!.priced, total: pricing!.total }) : priceBook.error ? t('business.performance.pricingUnknown') : undefined}
        onPress={() => router.push('/factory/catalog/pricing')}
        loading={priceBook.loading}
      />
    </View>
  );
}

// ── parts ────────────────────────────────────────────────────────────────

function useToneColor(tone: Tone): string {
  const c = useTheme().colors as unknown as Record<string, string>;
  const map: Record<Tone, string> = {
    neutral: c.textMuted,
    warning: c.warning ?? c.textMuted,
    danger: c.danger ?? c.textMuted,
    success: c.success ?? c.textMuted,
    info: c.electric ?? c.primary,
    primary: c.primary,
  };
  return map[tone];
}

function Stat({
  icon,
  label,
  value,
  hint,
  tone,
  onPress,
  loading,
}: {
  icon: IconName;
  label: string;
  value: string | null;
  hint?: string;
  tone: Tone;
  onPress?: () => void;
  loading: boolean;
}) {
  const color = useToneColor(tone);
  return (
    <Surface style={styles.stat} onPress={onPress} accessibilityLabel={joinList([label, value, hint])}>
      <View style={styles.statHead}>
        <Icon name={icon} size={18} color={color} />
        <Text variant="small" tone="muted" style={styles.flex} numberOfLines={2}>
          {label}
        </Text>
      </View>
      {loading && value === null ? (
        <SkeletonBox height={28} width={72} />
      ) : (
        // v7 motion: the real value counts up once when it arrives (final value at once with reduce motion).
        <CountText text={value ?? '—'} variant="heading" numberOfLines={1} adjustsFontSizeToFit />
      )}
      {hint ? (
        <Text variant="small" tone="muted" numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </Surface>
  );
}

/** Bars, newest at the end; a screen reader hears the total and the best bucket instead. */
function SalesBars({ points, periodName, money }: { points: SalesPoint[]; periodName: string; money: (n: number) => string }) {
  const { t } = useI18n();
  const c = useTheme().colors;
  const max = points.reduce((m, p) => Math.max(m, p.amount), 0);
  const total = points.reduce((s, p) => s + p.amount, 0);
  if (max <= 0) {
    return (
      <View style={styles.chartEmpty}>
        <Text variant="label">{t('business.performance.chartEmpty')}</Text>
        <Text variant="small" tone="muted">
          {t('business.performance.chartEmptyHint')}
        </Text>
      </View>
    );
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('business.performance.chartA11y', { period: periodName, total: money(total), max: money(max) })}>
      <Text variant="heading" tabular>
        {money(total)}
      </Text>
      <View style={styles.chart}>
        {points.map((p, i) => (
          <View key={p.date.getTime()} style={styles.barSlot}>
            <GrowIn delay={Math.min(i, 30) * 20} style={[styles.bar, { height: `${Math.max(p.amount > 0 ? 4 : 1, (p.amount / max) * 100)}%`, backgroundColor: p.amount > 0 ? c.primary : c.divider }]} />
          </View>
        ))}
      </View>
    </View>
  );
}

function ShareRow({ rank, title, value, hint, share }: { rank: number; title: string; value: string; hint: string; share: number }) {
  const c = useTheme().colors;
  return (
    <View style={styles.shareRow}>
      <View style={styles.statHead}>
        <Text variant="small" tone="muted" tabular>
          {rank}
        </Text>
        <Text variant="body" style={styles.flex} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="label" tabular>
          {value}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: c.divider }]}>
        <GrowIn axis="x" origin="start" delay={rank * 60} style={[styles.fill, { width: `${share * 100}%`, backgroundColor: c.primary }]} />
      </View>
      <Text variant="small" tone="muted">
        {hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s12 },
  stat: { flexGrow: 1, flexBasis: '45%', gap: space.s8, minHeight: 112 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: space.s8 },
  section: { gap: space.s8 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 140, gap: 2, marginTop: space.s12 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopStartRadius: 3, borderTopEndRadius: 3 },
  chartEmpty: { paddingVertical: space.s24, alignItems: 'center', gap: space.s4 },
  shareRow: { gap: space.s4, paddingVertical: space.s4 },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
});
