/**
 * Small pieces shared by the role homes: the notifications bell (with the
 * unread count), the «يحتاج ردك» section, the section title row, and the
 * narrow-screen test.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import {
  Icon,
  Rise,
  SkeletonBox,
  Text,
  elevation,
  useI18n,
  useTheme,
  useUnreadNotifications,
  type PartRequestSummary,
} from '@montra/core';
import { NeedsReplyCard } from './NeedsReplyCard';

/** Most Android phones here are 360 wide: under 380 the pictures give the words some of their room. */
export const useNarrow = () => useWindowDimensions().width < 380;

/** 44×44 bell; `onInk` on the navy header, otherwise on white. */
export function BellButton({ onInk = false }: { onInk?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const unread = useUnreadNotifications((s) => s.count);
  const label = unread > 0 ? t('roleHome.bellUnread', { count: unread }) : t('roleHome.bell');
  return (
    <Pressable
      onPress={() => router.navigate('/(tabs)/inbox')}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.bell, { borderRadius: theme.radius.md, backgroundColor: onInk ? c.ink2 : c.card }, onInk ? null : elevation(1)]}
    >
      <Icon name="notifications-outline" size={22} color={onInk ? c.onInk : c.text} />
      {unread > 0 ? (
        <View style={[styles.count, { backgroundColor: onInk ? c.card : c.action }]}>
          <Text tabular style={[styles.countText, { color: onInk ? c.ink : c.onAction }]}>
            {unread > 99 ? '99+' : String(unread)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionRow}>
      <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
        {title}
      </Text>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityRole="link" style={styles.link}>
          <Text variant="label" tone="link">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * «يحتاج ردك»: open requests with offers (up to `max`), else the latest open
 * request waiting for offers, else nothing. Skeleton while the first page loads.
 */
export function NeedsReplySection({
  loading,
  needsReply,
  open,
  max = 2,
  startIndex = 0,
  emptyHint,
  newOffers = {},
}: {
  loading: boolean;
  needsReply: PartRequestSummary[];
  open: PartRequestSummary[];
  max?: number;
  startIndex?: number;
  emptyHint?: ReactNode;
  /** Offers from the last 24 h per request (API v2 role summary). */
  newOffers?: Record<string, number>;
}) {
  const { t } = useI18n();
  if (loading) {
    return (
      <View style={styles.gap}>
        <SectionTitle title={t('roleHome.needsReply')} />
        <SkeletonBox height={132} />
      </View>
    );
  }
  const list = needsReply.length ? needsReply.slice(0, max) : open.slice(0, 1);
  if (!list.length) return emptyHint ? <>{emptyHint}</> : null;
  return (
    <View style={styles.gap}>
      <SectionTitle
        title={needsReply.length ? t('roleHome.needsReply') : t('roleHome.waitingTitle')}
        action={open.length > list.length ? { label: t('roleHome.all'), onPress: () => router.navigate('/(tabs)/requests') } : undefined}
      />
      {list.map((r, i) => (
        <Rise key={r.id} index={startIndex + i}>
          <NeedsReplyCard item={r} newOffers={newOffers[r.id]} />
        </Rise>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 4, end: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // 44 to touch, without pushing the section's content down (titles keep one gap with or without a link).
  link: { minHeight: 44, minWidth: 44, marginVertical: -10, justifyContent: 'center', alignItems: 'flex-end' },
});
