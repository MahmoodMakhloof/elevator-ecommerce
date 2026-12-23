/**
 * One line of «الصندوق» inside a white card: photo or the kind's icon, title (bold until it is
 * opened), one or two muted lines saying what is asked, where and when, then the answer at the
 * end: a small «سعّر» button for a request to price, my price once it is sent, a chevron for
 * everything else. The rows of a section touch, so the list stays one FlatList and still reads
 * as one card. Also the row of the full «طلبات عرض سعر» list (trader/market/InboxRow).
 */

import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Button, Icon, SkeletonBox, Text, assetUrl, elevation, inReadingOrder, useI18n, useTheme, type IconName } from '@montra/core';

export function InboxThumb({ image, icon, size }: { image: string | null; icon: IconName; size: number }) {
  const theme = useTheme();
  const c = theme.colors;
  const uri = image ? (assetUrl(image) ?? image) : null;
  return (
    <View
      style={[
        styles.thumb,
        { width: size, height: size, borderRadius: size > 56 ? theme.radius.md : theme.radius.sm, backgroundColor: uri ? c.muted : c.actionSoft, borderColor: c.border, borderWidth: uri ? 1 : 0 },
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.image} contentFit="cover" recyclingKey={uri} transition={200} accessible={false} />
      ) : (
        <Icon name={icon} size={Math.round(size * 0.46)} color={c.actionText} />
      )}
    </View>
  );
}

export interface InboxCardRowProps {
  title: string;
  /** What is asked («جهّز للشحن»), before the muted part; ink. */
  ask?: string | null;
  /** Green for good news («صفقة مؤكدة»). */
  askTone?: 'default' | 'success';
  /** «الجيزة · منذ 22 دقيقة». */
  detail: string | null;
  /** New to the user: the title is bold. */
  fresh: boolean;
  image: string | null;
  icon: IconName;
  /** A button at the end («سعّر»); without it the row ends with `trailing`, else a chevron. */
  action?: string | null;
  /** My price, at the end. */
  trailing?: ReactNode;
  first: boolean;
  last: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}

export const InboxCardRow = memo(function InboxCardRow(p: InboxCardRowProps) {
  const theme = useTheme();
  const { locale } = useI18n();
  const c = theme.colors;
  const r = theme.radius.lg;
  return (
    <View
      style={[
        styles.shell,
        { backgroundColor: c.card, borderTopStartRadius: p.first ? r : 0, borderTopEndRadius: p.first ? r : 0, borderBottomStartRadius: p.last ? r : 0, borderBottomEndRadius: p.last ? r : 0 },
        elevation(1),
      ]}
    >
      <Pressable
        onPress={p.onPress}
        accessibilityRole="button"
        accessibilityLabel={p.accessibilityLabel}
        accessibilityHint={p.accessibilityHint}
        style={({ pressed }) => [styles.row, !p.first && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
      >
        <InboxThumb image={p.image} icon={p.icon} size={48} />
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={2} style={{ fontWeight: p.fresh ? '700' : '500' }}>
            {inReadingOrder(p.title, locale)}
          </Text>
          <Text variant="small" tabular numberOfLines={2} style={styles.detail}>
            {p.ask ? <Text variant="small" style={[styles.detail, styles.ask, { color: p.askTone === 'success' ? c.success : c.text }]}>{p.ask}</Text> : null}
            {p.ask && p.detail ? ' · ' : ''}
            {p.ask || !p.detail ? p.detail : inReadingOrder(p.detail, locale)}
          </Text>
        </View>
        {p.action ? (
          // Same place as the row; a real button so the answer is one obvious tap.
          <Button label={p.action} accessibilityLabel={`${p.action}: ${p.title}`} variant="actionOutline" onPress={p.onPress} style={styles.action} />
        ) : (
          (p.trailing ?? <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />)
        )}
      </Pressable>
    </View>
  );
});

/** First load, in the shape of what comes: the first card, then a card of rows. */
export function InboxSkeleton({ label, card }: { label: string; card: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={styles.skeleton} accessibilityRole="progressbar" accessibilityLabel={label}>
      {card ? <SkeletonBox height={168} /> : null}
      <View style={{ backgroundColor: c.card, borderRadius: theme.radius.lg }}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
            <SkeletonBox width={48} height={48} style={{ borderRadius: theme.radius.sm }} />
            <View style={[styles.body, styles.skeletonLines]}>
              <SkeletonBox width="70%" height={14} style={{ borderRadius: theme.radius.xs }} />
              <SkeletonBox width="45%" height={12} style={{ borderRadius: theme.radius.xs }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  shell: { marginHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 72 },
  pressed: { opacity: 0.7 },
  body: { flex: 1, minWidth: 0 },
  detail: { fontSize: 13 },
  ask: { fontWeight: '500' },
  action: { paddingHorizontal: 14 },
  skeleton: { padding: 16, gap: 16 },
  skeletonLines: { gap: 8 },
});
