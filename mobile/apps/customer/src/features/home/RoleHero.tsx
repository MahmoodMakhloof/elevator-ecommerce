/**
 * The technician's and the company's Home header (web RoleHero parity): a photo under a navy
 * veil with the greeting, the role badge and one field (search | «المساعد»), then one white
 * card overlapping it with the four shortcuts the role uses every day. What waits is a count
 * on its own shortcut, so the offers and the nearby jobs start on the first screen.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, MontraLogo, Text, elevation, joinList, useI18n, useTheme, type IconName } from '@montra/core';
import { BellButton, useNarrow } from './HomeParts';
import { HomeSearch } from './HomeSearch';

const BAND = require('../../../assets/home/hero-band.jpg');

export interface HeroAction {
  href: Href;
  label: string;
  icon: IconName;
  /** How many wait behind it («طلبات الشغل» 3). */
  count?: number;
}

export function RoleHero({ title, badge, actions, searchPlaceholder }: { title: string; badge?: ReactNode; actions: HeroAction[]; searchPlaceholder: string }) {
  const theme = useTheme();
  const { locale } = useI18n();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const narrow = useNarrow();

  return (
    <View>
      <View style={[styles.band, { backgroundColor: c.ink, paddingTop: insets.top + 10 }]}>
        <Image source={BAND} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.ink, opacity: 0.85 }]} />
        <View style={styles.brandRow}>
          <MontraLogo tone="ink" height={22} />
          <BellButton onInk />
        </View>
        <View>
          <Text variant="subheading" style={[styles.title, { color: c.onInk }]} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          {badge ? <View style={styles.badgeRow}>{badge}</View> : null}
        </View>
        <HomeSearch placeholder={searchPlaceholder} />
      </View>

      <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(2)]}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            onPress={() => router.push(a.href)}
            accessibilityRole="button"
            accessibilityLabel={joinList([a.label, a.count ? String(a.count) : null], locale)}
            style={({ pressed }) => [styles.action, pressed && { backgroundColor: c.background }]}
          >
            <View style={[styles.actionIcon, { backgroundColor: c.actionSoft }]}>
              <Icon name={a.icon} size={22} color={c.actionText} />
              {a.count ? (
                <View style={[styles.count, { backgroundColor: c.action, borderColor: c.card }]}>
                  <Text variant="small" tabular style={[styles.countText, { color: c.onAction }]}>
                    {a.count > 99 ? '99+' : String(a.count)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text variant="small" numberOfLines={2} style={[styles.actionLabel, narrow && styles.actionLabelNarrow, { color: c.text }]}>
              {a.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { paddingHorizontal: 16, paddingBottom: 56, gap: 12, overflow: 'hidden' },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  card: { marginHorizontal: 16, marginTop: -40, flexDirection: 'row', paddingHorizontal: 2, overflow: 'hidden' },
  action: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 14, paddingBottom: 10, minHeight: 48 },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  // The full column width: a box as tight as the word loses its last letter on some Android phones («المتجر»).
  actionLabel: { alignSelf: 'stretch', textAlign: 'center', fontSize: 13, lineHeight: 20, fontWeight: '500' },
  // Four labels on one line each at 360.
  actionLabelNarrow: { fontSize: 12 },
  count: { position: 'absolute', top: -4, start: -4, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
});
