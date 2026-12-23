/**
 * Header bell of «الصندوق» on the navy header: opens the notifications, with the unread count
 * (kept by the root layout). Same tile as the customer app's bell on ink.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, listSeparator, unreadBadgeLabel, useI18n, useTheme, useUnreadNotifications } from '@montra/core';

export function NotificationsBell() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const count = useUnreadNotifications((s) => s.count);
  const label = unreadBadgeLabel(count);
  return (
    <Pressable
      onPress={() => router.push('/account/notifications')}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${t('shared.screens.notifications')}${listSeparator()}${t('shared.account.unread', { count })}` : t('shared.screens.notifications')}
      hitSlop={2}
      style={({ pressed }) => [styles.button, { backgroundColor: c.ink2, borderRadius: theme.radius.md, opacity: pressed ? 0.8 : 1 }]}
    >
      <Icon name="notifications-outline" size={22} color={c.onInk} />
      {label ? (
        <View style={[styles.badge, { backgroundColor: c.onInk }]}>
          <Text tabular style={[styles.badgeText, { color: c.ink }]}>
            {label}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, end: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
});
