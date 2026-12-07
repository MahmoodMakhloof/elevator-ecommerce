/**
 * OWNER: stream "ui-flows". Tender screens, premium pass (docs/DESIGN_PREMIUM.md):
 *   TenderHero — the navy hero: title, status, the five floors
 *   (draft → published → bids → award → rating), live countdown, bid count.
 *   BidRow — a revealed bid as one compact row (name, rating, total, «أقل سعر»);
 *   it opens the bid sheet that holds the only «ترسية».
 * The sealed-envelope motion (core SealedBox / SealedBid / Reveal) is untouched.
 * Same file in apps/customer and apps/business.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card, FloorIndicator, Icon, LowestBadge, Price, Stars, Text, WinnerStamp, useCountdown, useI18n, useTheme, type tendersApi } from '@montra/core';

/** Index of the floor waiting now (5 = all done); null when the tender ended without a deal. */
export function tenderFloor(status: tendersApi.TenderStatus, rated = false): number | null {
  switch (status) {
    case 'DRAFT':
    case 'PENDING_PAYMENT':
      return 1;
    case 'OPEN':
      return 2;
    case 'CLOSED':
      return 3;
    case 'AWARDED':
      return rated ? 5 : 4;
    default:
      return null;
  }
}

function Countdown({ deadline }: { deadline: string }) {
  const { t } = useI18n();
  const cd = useCountdown(deadline);
  if (cd.done) return <Text variant="caption" tone="onInkMuted">{t('flows.tender.closed')}</Text>;
  return (
    <View style={styles.inline}>
      <Text variant="caption" tone="onInkMuted">{t('flows.tender.closesIn')}</Text>
      {cd.days > 0 ? <Text variant="caption" tone="onInk">{t('common.units.days', { count: cd.days })}</Text> : null}
      <Text variant="bodyStrong" tone="onInk" tabular style={styles.ltr}>
        {cd.text}
      </Text>
    </View>
  );
}

export function TenderHero({
  title,
  badge,
  meta,
  floor,
  deadline,
  bidsCount,
}: {
  title: string;
  badge: ReactNode;
  meta: string;
  floor: number | null;
  deadline?: string | null;
  bidsCount?: number | null;
}) {
  const { t } = useI18n();
  const c = useTheme().colors;
  const steps = ['draft', 'published', 'bids', 'award', 'rating'].map((k) => t(`flows.floors.tender.${k}`));
  return (
    <Card tone="ink" style={styles.hero}>
      <Text variant="title" tone="onInk" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.inline}>
        {badge}
        <Text variant="caption" tone="onInkMuted" style={styles.flex}>
          {meta}
        </Text>
      </View>
      {floor !== null ? <FloorIndicator steps={steps} current={floor} variant="dark" size="md" style={styles.floors} /> : null}
      {deadline || bidsCount != null ? (
        <View style={[styles.inline, styles.facts]}>
          {deadline ? (
            <View style={styles.inline}>
              <Icon name="time-outline" size={18} color={c.onInkMuted} />
              <Countdown deadline={deadline} />
            </View>
          ) : null}
          {bidsCount != null ? (
            <View style={styles.inline}>
              <Icon name="lock-closed-outline" size={16} color={c.onInkMuted} />
              <Text variant="bodyStrong" tone="onInk" tabular>
                {String(bidsCount)}
              </Text>
              <Text variant="caption" tone="onInkMuted">{t('flows.tender.bids')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

export function BidRow({
  name,
  rating,
  ratingCount,
  days,
  total,
  currency,
  decimals,
  lowest,
  winner,
  justAwarded,
  onPress,
}: {
  name: string;
  rating?: number | null;
  ratingCount?: number | null;
  days?: string | null;
  total: number;
  currency: string;
  decimals: number;
  lowest: boolean;
  winner: boolean;
  justAwarded: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      testID="bid-row"
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.muted : winner ? c.actionSoft : 'transparent' }]}
    >
      <View style={styles.flex}>
        <View style={styles.inline}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {name}
          </Text>
          {winner ? <WinnerStamp animate={justAwarded} /> : null}
        </View>
        <View style={styles.inline}>
          {rating ? (
            <>
              <Stars rating={rating} size={12} />
              <Text variant="caption" tone="muted" tabular>{`${rating.toFixed(1)} (${ratingCount ?? 0})`}</Text>
            </>
          ) : null}
          {days ? <Text variant="caption" tone="muted">{days}</Text> : null}
        </View>
      </View>
      <View style={styles.end}>
        <Price amount={total} currency={currency} decimals={decimals} variant="bodyStrong" />
        {lowest ? <LowestBadge /> : null}
      </View>
      <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8 },
  floors: { marginTop: 8 },
  facts: { marginTop: 8, gap: 24, flexWrap: 'wrap' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1, gap: 4 },
  shrink: { flexShrink: 1 },
  end: { alignItems: 'flex-end', gap: 4 },
  ltr: { writingDirection: 'ltr' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12 },
});
