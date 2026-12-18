/**
 * OWNER: agent "customer-store" — Loyalty (Montra Rewards).
 *
 * The backend program is tier-based, not points: delivered spend over a
 * rolling window sets the tier (Bronze / Silver / Gold), and each tier gives
 * a percentage discount applied automatically at checkout, up to a monthly
 * cap. This screen shows exactly those figures (GET /client/loyalty/me).
 */

import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { Badge, Card, EmptyState, ErrorState, formatNumber, Icon, Loading, Screen, SectionHeader, storeApi, Text, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { useMoney } from '../../src/features/store/lib/format';

function pct(n: number): string {
  return `${formatNumber(n, 1)}%`;
}

export default function ShopLoyaltyScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => storeApi.loyalty(signal), [signedIn], { enabled: signedIn });

  const head = <Stack.Screen options={{ title: t('store.screens.loyalty') }} />;
  if (!signedIn) {
    return (
      <Screen padded={false}>
        {head}
        <SignInPrompt context="loyalty" />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        {head}
        <Loading />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {head}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  if (!data.enabled) {
    return (
      <Screen padded={false}>
        {head}
        <EmptyState icon="ribbon-outline" title={t('store.loyalty.disabled')} message={t('store.loyalty.disabledHint')} />
      </Screen>
    );
  }

  const tierColor = data.tier === 'GOLD' ? theme.colors.star : data.tier === 'SILVER' ? theme.colors.textMuted : theme.colors.warning;
  const progress = Math.max(0, Math.min(1, data.progressToNextTier ?? 1));

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {head}
      <Card style={styles.card}>
        <View style={styles.row}>
          <Icon name="ribbon" size={40} color={tierColor} />
          <View style={styles.flex}>
            <Text variant="caption">{t('store.loyalty.yourTier')}</Text>
            <Text variant="title" accessibilityRole="header">
              {t(`store.loyalty.tiers.${data.tier}`)}
            </Text>
          </View>
          <Badge label={t('store.loyalty.discount', { percent: pct(data.discountPercent) })} tone={data.discountPercent > 0 ? 'success' : 'neutral'} />
        </View>
        <Text variant="body">{t('store.loyalty.spent', { amount: money(data.deliveredValueInWindow), days: data.windowDays })}</Text>
        {data.nextTier ? (
          <View style={styles.progressWrap}>
            <View
              style={[styles.track, { backgroundColor: theme.colors.muted }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
              accessibilityLabel={t('store.loyalty.toNext', { amount: money(data.amountToNextTier ?? 0), tier: t(`store.loyalty.tiers.${data.nextTier}`) })}
            >
              <View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: theme.colors.electric }]} />
            </View>
            <Text variant="caption">{t('store.loyalty.toNext', { amount: money(data.amountToNextTier ?? 0), tier: t(`store.loyalty.tiers.${data.nextTier}`) })}</Text>
          </View>
        ) : (
          <Text variant="caption" tone="success">
            {t('store.loyalty.topTier')}
          </Text>
        )}
      </Card>

      {data.monthlyCap > 0 ? (
        <Card style={styles.card}>
          <Text variant="subheading">{t('store.loyalty.monthlyTitle')}</Text>
          <Text variant="body">{t('store.loyalty.monthlyUsed', { used: money(data.monthlyDiscountUsed), cap: money(data.monthlyCap) })}</Text>
          <Text variant="caption">{t('store.loyalty.monthlyRemaining', { amount: money(data.monthlyCapRemaining) })}</Text>
        </Card>
      ) : null}

      <SectionHeader title={t('store.loyalty.tiersTitle')} />
      <Card padded={false}>
        {data.tiers.map((tier) => (
          <View key={tier.tier} style={[styles.tierRow, { borderBottomColor: theme.colors.border }, tier.tier === data.tier && { backgroundColor: theme.colors.accent }]}>
            <Text variant="bodyStrong" style={styles.flex}>
              {t(`store.loyalty.tiers.${tier.tier}`)}
            </Text>
            <Text variant="caption">{t('store.loyalty.threshold', { amount: money(tier.threshold) })}</Text>
            <Text variant="label">{pct(tier.discountPercent)}</Text>
          </View>
        ))}
      </Card>
      <Text variant="caption">{t('store.loyalty.howItWorks', { days: data.windowDays })}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  progressWrap: { gap: 6 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8 },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
