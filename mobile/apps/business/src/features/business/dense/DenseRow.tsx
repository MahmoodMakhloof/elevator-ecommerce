import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon, SkeletonBox, Text, assetUrl, useTheme, type IconName } from '@montra/core';
import { radii, space, strongTag } from './tokens';

/** What the row's tag says: NEW = ink (act now), ACTIVE = action-soft, DONE = success-soft, CLOSED = grey. */
export type RowTone = 'new' | 'active' | 'done' | 'closed';

export interface DenseRowProps {
  title: string;
  /** Short relative time, top end («منذ 4 د»). */
  when?: string | null;
  /** One muted line under the title («القاهرة · 1 قطعة»). */
  meta?: string | null;
  /** What is asked of the user («سعّر الآن», «جهّز للشحن», «تم التسليم»). */
  tag?: string | null;
  tone: RowTone;
  /** Who is asking («فني PRO», «شركة», «عميل»). */
  who?: string | null;
  /** Verified requester (technician / company): a shield before `who`. */
  whoVerified?: boolean;
  /** Optional second muted line under `meta` (requester history, offers so far). */
  note?: string | null;
  /** Amber side bar: only for items that are new to the user. */
  fresh?: boolean;
  /** Real photo (part request) — otherwise the kind icon on a sunken tile. */
  image?: string | null;
  icon: IconName;
  /** Price or other number aligned at the bottom end. */
  trailing?: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}

/**
 * The «InboxRow» pattern of S-Trader: full-bleed white row, 1 px divider,
 * 52 px thumbnail (radius 8), title 14/600, time 11 muted, meta 12 muted, then
 * the action tag and the who-is-asking badge. The amber 3 px side bar marks new
 * items only (one of the screen's two amber elements). Memoised: lists poll.
 */
export const DenseRow = memo(function DenseRow(p: DenseRowProps) {
  const theme = useTheme();
  const c = theme.colors;
  const tagColors =
    p.tone === 'new'
      ? strongTag(theme.dark)
      : p.tone === 'active'
        ? { bg: c.actionSoft, fg: c.actionText }
        : p.tone === 'done'
          ? { bg: c.successSoft, fg: c.success }
          : { bg: c.muted, fg: c.textMuted };
  const uri = p.image ? (assetUrl(p.image) ?? p.image) : null;
  return (
    <Pressable
      onPress={p.onPress}
      accessibilityRole="button"
      accessibilityLabel={p.accessibilityLabel}
      accessibilityHint={p.accessibilityHint}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? c.background : c.card,
          borderBottomColor: c.divider,
          borderStartColor: p.fresh ? c.signal : 'transparent',
        },
      ]}
    >
      <View style={[styles.thumb, { backgroundColor: c.muted }]}>
        {uri ? (
          <Image source={{ uri }} style={styles.thumbImage} contentFit="cover" recyclingKey={uri} transition={200} />
        ) : (
          <Icon name={p.icon} size={24} color={c.textMuted} />
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text style={[styles.title, { color: c.text }]} numberOfLines={2}>
            {p.title}
          </Text>
          {p.when ? (
            <Text style={[styles.when, { color: c.textMuted }]} tabular numberOfLines={1}>
              {p.when}
            </Text>
          ) : null}
        </View>
        {p.meta ? (
          <Text variant="small" style={{ color: c.textMuted }} numberOfLines={1}>
            {p.meta}
          </Text>
        ) : null}
        {p.note ? (
          <Text variant="small" style={{ color: c.textMuted }} numberOfLines={1}>
            {p.note}
          </Text>
        ) : null}
        {p.tag || p.who || p.trailing ? (
          <View style={styles.tags}>
            {p.tag ? (
              <View style={[styles.tag, { backgroundColor: tagColors.bg }]}>
                <Text style={[styles.tagText, { color: tagColors.fg }]} numberOfLines={1}>
                  {p.tag}
                </Text>
              </View>
            ) : null}
            {p.who ? (
              <View style={[styles.tag, styles.who, { backgroundColor: p.whoVerified ? c.successSoft : c.muted }]}>
                {p.whoVerified ? <Icon name="shield-checkmark" size={12} color={c.success} /> : null}
                <Text style={[styles.tagText, { color: p.whoVerified ? c.success : c.textMuted, fontWeight: '500' }]} numberOfLines={1}>
                  {p.who}
                </Text>
              </View>
            ) : null}
            <View style={styles.flex} />
            {p.trailing}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.s12,
    paddingVertical: space.s12,
    paddingHorizontal: space.s16,
    borderBottomWidth: 1,
    borderStartWidth: 3,
    minHeight: 76,
  },
  thumb: { width: 52, height: 52, borderRadius: radii.thumb, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImage: { width: 52, height: 52 },
  body: { flex: 1, minWidth: 0, gap: space.s4 },
  titleLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.s8 },
  title: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 21 },
  when: { fontSize: 12, fontWeight: '500', lineHeight: 18 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: space.s8, marginTop: space.s4 },
  tag: { borderRadius: radii.badge, paddingHorizontal: space.s8, paddingVertical: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.s4 },
  tagText: { fontSize: 12, fontWeight: '600', lineHeight: 18 },
  flex: { flex: 1 },
});

/** List skeleton in the row's exact shape (no layout jump when data arrives). */
export function DenseRowSkeleton({ rows = 6, label }: { rows?: number; label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.row, { backgroundColor: c.card, borderBottomColor: c.divider, borderStartColor: 'transparent' }]}>
          <SkeletonBox width={52} height={52} style={{ borderRadius: radii.thumb }} />
          <View style={[styles.body, { gap: space.s8 }]}>
            <SkeletonBox width="70%" height={14} style={{ borderRadius: radii.badge }} />
            <SkeletonBox width="45%" height={12} style={{ borderRadius: radii.badge }} />
            <SkeletonBox width={120} height={18} style={{ borderRadius: radii.badge }} />
          </View>
        </View>
      ))}
    </View>
  );
}
