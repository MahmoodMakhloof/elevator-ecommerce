/**
 * Small pieces shared by the role homes: the notifications bell (with the
 * unread count), the section title row, and the narrow-screen test.
 */

import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, elevation, useI18n, useTheme, useUnreadNotifications } from '@montra/core';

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
        // White on the navy header in both themes (the dark theme's card is navy too).
        <View style={[styles.count, { backgroundColor: onInk ? c.onInk : c.action }]}>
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 4, end: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // 44 to touch, without pushing the section's content down (titles keep one gap with or without a link).
  link: { minHeight: 44, minWidth: 44, marginVertical: -10, justifyContent: 'center', alignItems: 'flex-end' },
});
