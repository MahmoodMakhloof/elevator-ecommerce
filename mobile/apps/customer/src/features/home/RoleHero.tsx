/**
 * The technician's and the company's Home header (web RoleHero parity, 2026-12-20):
 * a photo under a navy veil with the greeting, the role badge and «اسأل مساعد مونترا»
 * (the role's own hint), then one white card overlapping it: up to three live
 * numbers and four shortcuts the role uses every day. Short and calm: no big blocks.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, MontraLogo, SkeletonBox, Text, elevation, useTheme, type IconName } from '@montra/core';
import { AskField } from './AskField';
import { BellButton } from './HomeParts';

const BAND = require('../../../assets/home/hero-band.jpg');

export interface HeroStat {
  value: number | undefined;
  label: string;
  href: Href;
  /** Shown in the action colour when above zero (something new waits). */
  hot?: boolean;
}

export interface HeroAction {
  href: Href;
  label: string;
  icon: IconName;
}

export function RoleHero({
  title,
  badge,
  stats,
  actions,
  askPlaceholder,
}: {
  title: string;
  badge?: ReactNode;
  stats?: HeroStat[];
  actions: HeroAction[];
  askPlaceholder: string;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  return (
    <View>
      <View style={[styles.band, { backgroundColor: c.ink, paddingTop: insets.top + 16 }]}>
        <Image source={BAND} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.ink, opacity: 0.85 }]} />
        <View style={styles.brandRow}>
          <MontraLogo tone="ink" height={22} />
          <BellButton onInk />
        </View>
        <View>
          <Text variant="subheading" style={{ color: c.onInk, fontSize: 19 }} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          {badge ? <View style={styles.badgeRow}>{badge}</View> : null}
        </View>
        <AskField placeholder={askPlaceholder} testID="role-ask" />
      </View>

      <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(2)]}>
        {stats?.length ? (
          <View style={[styles.stats, { borderBottomColor: c.divider }]}>
            {stats.map((s, i) => (
              <Pressable
                key={s.label}
                onPress={() => router.push(s.href)}
                accessibilityRole="button"
                accessibilityLabel={`${s.value ?? ''} ${s.label}`}
                style={({ pressed }) => [styles.stat, i > 0 && { borderStartWidth: 1, borderStartColor: c.divider }, pressed && { backgroundColor: c.background }]}
              >
                {s.value === undefined ? (
                  <SkeletonBox width={28} height={24} />
                ) : (
                  <Text tabular style={[styles.statN, { color: s.hot && s.value > 0 ? c.actionText : c.text }]}>
                    {String(s.value)}
                  </Text>
                )}
                <Text variant="small" tone="muted" numberOfLines={1}>
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => router.push(a.href)}
              accessibilityRole="button"
              accessibilityLabel={a.label}
              style={({ pressed }) => [styles.action, pressed && { backgroundColor: c.background }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: c.actionSoft }]}>
                <Icon name={a.icon} size={20} color={c.actionText} />
              </View>
              <Text variant="small" numberOfLines={2} style={[styles.actionLabel, { color: c.text }]}>
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  band: { paddingHorizontal: 16, paddingBottom: 48, gap: 16, overflow: 'hidden' },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  card: { marginHorizontal: 16, marginTop: -32, overflow: 'hidden' },
  stats: { flexDirection: 'row', borderBottomWidth: 1 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 14, paddingHorizontal: 4 },
  statN: { fontSize: 20, fontWeight: '700' },
  actions: { flexDirection: 'row' },
  action: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 2, minHeight: 48 },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { textAlign: 'center', fontWeight: '600' },
});
