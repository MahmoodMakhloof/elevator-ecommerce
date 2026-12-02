/** OWNER: foundation. Shared tab-bar styling for the trader and factory groups. */

import { Icon, unreadBadgeLabel, useTheme, useUnreadNotifications, type IconName } from '@montra/core';

export function tabIcon(outline: IconName, filled: IconName) {
  return ({ color, size, focused }: { color: string; size: number; focused: boolean }) => (
    <Icon name={focused ? filled : outline} color={color} size={size} />
  );
}

export function useTabScreenOptions() {
  const { colors: c } = useTheme();
  return {
    tabBarActiveTintColor: c.electric,
    tabBarInactiveTintColor: c.textMuted,
    tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
    tabBarLabelStyle: { fontSize: 12, fontWeight: '600' as const },
    headerStyle: { backgroundColor: c.card },
    headerTintColor: c.text,
    headerTitleStyle: { fontWeight: '700' as const },
    headerShadowVisible: false,
    sceneStyle: { backgroundColor: c.background },
  };
}

/** Options for the More tab: carries the unread-notifications badge (count kept by the root layout). */
export function useMoreTabBadge() {
  const { colors: c } = useTheme();
  const count = useUnreadNotifications((s) => s.count);
  return { tabBarBadge: unreadBadgeLabel(count), tabBarBadgeStyle: { backgroundColor: c.danger, color: c.onDanger } };
}
