/**
 * OWNER: agent "business-trader" — growth item 6, «تقرير أدائك»: this month /
 * last month in my country's time (marketApi.traderMonthReport → GET
 * /trader/market/stats?period=…): received, seen, replied, chosen, median reply
 * time, rank in my category, requests from my shop sticker, the requests I
 * missed, and (owner) the monthly-summary switch. Definitions live in the
 * backend (open-market/trader-report.ts); this screen only shows them.
 * Opened from the market list and from the monthly-summary push.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  ErrorState,
  Loading,
  Screen,
  SectionHeader,
  SegmentedTabs,
  Text,
  apiErrorMessage,
  formatDate,
  marketApi,
  toast,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { radii, shadow, space } from '../../src/features/business/dense/tokens';
import { useTeamRole } from '../../src/lib/teamRole';

type Period = 'current' | 'previous';

export default function TraderMarketReportScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const params = useLocalSearchParams<{ period?: string }>();
  const { role } = useTeamRole();
  const [period, setPeriod] = useState<Period>(params.period === 'previous' ? 'previous' : 'current');
  const [optOut, setOptOut] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => marketApi.traderMonthReport(period), [period]);

  const title = <Stack.Screen options={{ title: t('trader.monthReport.title') }} />;
  if (loading && !data) return (<>{title}<Loading /></>);
  if (error) return (<>{title}<ErrorState error={error} onRetry={reload} /></>);

  const r: marketApi.TraderMonthReport | null = data ?? null;
  const off = optOut ?? r?.monthlyReportOptOut ?? false;
  const monthLabel = (m: string) => {
    const [y, mo] = m.split('-').map(Number);
    try {
      return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(y, mo - 1, 15)),
      );
    } catch {
      return m;
    }
  };
  const statusLabel = (s: string) =>
    s === 'CLOSED' ? t('trader.monthReport.closed') : s === 'CANCELLED' ? t('trader.monthReport.cancelled') : t('trader.monthReport.expired');

  const toggle = async (enabled: boolean) => {
    setSaving(true);
    setOptOut(!enabled);
    try {
      const res = await marketApi.setMonthlyReport(enabled);
      setOptOut(res.monthlyReportOptOut);
      toast.success(t('trader.monthReport.saved'));
    } catch (err) {
      setOptOut(!enabled ? false : true);
      toast.error(apiErrorMessage(err, t('trader.monthReport.failed')));
    } finally {
      setSaving(false);
    }
  };

  const tile = (label: string, value: string, hint?: string) => (
    <View key={label} style={[styles.tile, { backgroundColor: theme.colors.card }, shadow(1, theme.colors.ink)]}>
      <Text variant="small" numberOfLines={2}>
        {label}
      </Text>
      <Text variant="bodyStrong" tabular>
        {value}
      </Text>
      {hint ? <Text variant="small" tone="muted">{hint}</Text> : null}
    </View>
  );

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <View style={{ gap: theme.spacing.md }}>
        <Text variant="caption" tone="muted">
          {t('trader.monthReport.subtitle')}
        </Text>
        <SegmentedTabs<Period>
          value={period}
          onChange={(p) => {
            setOptOut(null);
            setPeriod(p);
          }}
          options={[
            { key: 'current', label: t('trader.monthReport.current') },
            { key: 'previous', label: t('trader.monthReport.previous') },
          ]}
        />
        {!r ? (
          <Text variant="body">{t('trader.monthReport.missedNone')}</Text>
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: theme.colors.card }, shadow(1, theme.colors.ink)]}>
              <Text variant="small" tone="muted">
                {monthLabel(r.month)}
              </Text>
              <Text variant="bodyStrong">
                {t('trader.monthReport.headline', { count: r.received, seen: r.seen, replied: r.replied, chosen: r.chosen })}
              </Text>
              {r.replyRate != null ? (
                <Text variant="small" tone="muted">
                  {t('trader.monthReport.replyRate', { n: r.replyRate })}
                </Text>
              ) : null}
            </View>

            <View style={styles.tiles}>
              {tile(t('trader.monthReport.received'), String(r.received))}
              {tile(t('trader.monthReport.seen'), String(r.seen))}
              {tile(t('trader.monthReport.replied'), String(r.replied))}
              {tile(t('trader.monthReport.chosen'), String(r.chosen))}
              {tile(t('trader.monthReport.speed'), r.responseMinutes == null ? '—' : t('trader.monthReport.minutes', { count: r.responseMinutes }))}
              {tile(
                t('trader.monthReport.rank'),
                r.rank ? t('trader.monthReport.rankOf', { rank: r.rank.rank, of: r.rank.of }) : '—',
                r.rank && r.rankCategory
                  ? t('trader.monthReport.rankIn', { name: locale === 'en' ? r.rankCategory.name : r.rankCategory.nameAr || r.rankCategory.name })
                  : t('trader.monthReport.rankNone'),
              )}
              {r.shopRequests > 0 ? tile(t('trader.monthReport.shop'), String(r.shopRequests)) : null}
            </View>

            <SectionHeader title={t('trader.monthReport.missedTitle')} />
            <Text variant="caption" tone="muted">
              {t('trader.monthReport.missedHint')}
            </Text>
            {r.missed.length === 0 ? (
              <Text variant="body">{t('trader.monthReport.missedNone')}</Text>
            ) : (
              <View style={[styles.card, { backgroundColor: theme.colors.card, paddingVertical: space.s4 }, shadow(1, theme.colors.ink)]}>
                {r.missed.map((m, i) => (
                  <Pressable
                    key={m.requestId}
                    onPress={() => router.push({ pathname: '/trader/request/[id]', params: { id: m.requestId } })}
                    accessibilityRole="button"
                    style={[styles.row, i > 0 ? { borderTopWidth: 1, borderTopColor: theme.colors.divider } : null]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="label" numberOfLines={1}>
                        {m.title}
                      </Text>
                      <Text variant="small" tone="muted">
                        {m.reference} · {formatDate(m.dispatchedAt, locale, true)}
                      </Text>
                    </View>
                    <Text variant="small" tone="muted">
                      {statusLabel(m.status)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {r.missedCount > r.missed.length ? (
              <Text variant="small" tone="muted">
                {t('trader.monthReport.missedMore', { count: r.missedCount - r.missed.length })}
              </Text>
            ) : null}

            {role === 'OWNER' ? (
              <View style={[styles.card, styles.switchRow, { backgroundColor: theme.colors.card }, shadow(1, theme.colors.ink)]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="label">{t('trader.monthReport.summaryToggle')}</Text>
                  <Text variant="small" tone="muted">
                    {t('trader.monthReport.summaryHint')}
                  </Text>
                </View>
                <Switch
                  value={!off}
                  disabled={saving}
                  onValueChange={(v: boolean) => void toggle(v)}
                  trackColor={{ true: theme.colors.action, false: theme.colors.borderStrong }}
                  accessibilityRole="switch"
                  accessibilityLabel={t('trader.monthReport.summaryToggle')}
                  accessibilityState={{ checked: !off }}
                />
              </View>
            ) : null}

            <Text variant="small" tone="muted">
              {t('trader.monthReport.definitions')}
            </Text>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s8 },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, padding: space.s12, gap: space.s4, borderRadius: radii.card },
  card: { padding: space.s16, gap: space.s4, borderRadius: radii.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s12, minHeight: 48, paddingVertical: space.s8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.s12 },
});
