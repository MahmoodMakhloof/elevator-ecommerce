/**
 * The open-market usage meter («استخدمت ٧ من ٢٠ عرضًا هذا الشهر») — only when
 * the profit switch is on (phase ≠ OPEN): GET /trader/market/plan. Tapping it
 * opens the plan / subscription screen.
 */
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { router, type Href } from 'expo-router';
import { Text, formatDate, marketApi, useApi, useI18n, useTheme } from '@montra/core';

export function UsageMeter({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data } = useApi((signal) => marketApi.traderPlan(), []);
  const u = data?.usage;
  if (!u?.show) return null;
  const pct = u.limit ? Math.min(1, u.used / Math.max(1, u.limit)) : 0;
  const out = u.limited && (u.remaining ?? 0) <= 0;
  return (
    <Pressable
      onPress={() => router.push('/trader/market-plan' as Href)}
      accessibilityRole="button"
      style={[{ gap: 6, padding: theme.spacing.md, borderRadius: theme.radius.md, backgroundColor: out ? theme.colors.warningSoft : theme.colors.muted }, style]}
    >
      <Text variant="label" tone={out ? 'warning' : 'default'}>
        {u.limited
          ? t('trader.plan.usage', { used: u.used, limit: u.limit ?? 0 })
          : u.tier === 'EXEMPT'
            ? t('trader.plan.exempt')
            : t('trader.plan.unlimited')}
      </Text>
      {u.limited ? (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.border, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(pct * 100)}%`, height: 6, backgroundColor: out ? theme.colors.warning : theme.colors.electric }} />
        </View>
      ) : null}
      {u.limited && u.resetsAt ? <Text variant="caption">{t('trader.plan.resets', { date: formatDate(u.resetsAt, locale) })}</Text> : null}
      {out ? <Text variant="caption" tone="electric">{t('trader.plan.upgrade')}</Text> : null}
    </Pressable>
  );
}
