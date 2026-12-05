/** Header bell of «الصندوق»: opens the notifications, with the unread count (kept by the root layout). */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, listSeparator, unreadBadgeLabel, useI18n, useTheme, useUnreadNotifications } from '@montra/core';

/** `tone="ink"` on the navy inbox header (white icon). */
export function NotificationsBell({ tone = 'card' }: { tone?: 'card' | 'ink' } = {}) {
  const { t } = useI18n();
  const theme = useTheme();
  const count = useUnreadNotifications((s) => s.count);
  const label = unreadBadgeLabel(count);
  return (
    <Pressable
      onPress={() => router.push('/account/notifications')}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${t('shared.screens.notifications')}${listSeparator()}${t('shared.account.unread', { count })}` : t('shared.screens.notifications')}
      hitSlop={8}
      style={styles.button}
    >
      <Icon name="notifications-outline" size={24} color={tone === 'ink' ? theme.colors.onInk : theme.colors.text} />
      {label ? (
        <View style={[styles.badge, { backgroundColor: theme.colors.danger, borderRadius: theme.radius.full }]}>
          <Text variant="small" style={{ color: theme.colors.onDanger, fontWeight: '700' }}>
            {label}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginEnd: 4 },
  badge: { position: 'absolute', top: 6, end: 4, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
