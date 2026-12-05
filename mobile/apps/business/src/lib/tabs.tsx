/** OWNER: foundation. Shared tab-bar styling for the trader and factory groups. */

import { Icon, unreadBadgeLabel, useHeaderTitleStyle, useTabLabelStyle, useTheme, useUnreadNotifications, type IconName } from '@montra/core';

export function tabIcon(outline: IconName, filled: IconName) {
  return ({ color, size, focused }: { color: string; size: number; focused: boolean }) => (
    <Icon name={focused ? filled : outline} color={color} size={size} />
  );
}

export function useTabScreenOptions() {
  const { colors: c } = useTheme();
  const headerTitleStyle = useHeaderTitleStyle();
  const tabBarLabelStyle = useTabLabelStyle();
  // DESIGN v2: white bar, 1 px #E1E4EB top border, active = action-text blue, inactive #5D6A80.
  return {
    tabBarActiveTintColor: c.actionText,
    tabBarInactiveTintColor: c.tabInactive,
    tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border, borderTopWidth: 1 },
    tabBarLabelStyle,
    headerStyle: { backgroundColor: c.card },
    headerTintColor: c.text,
    headerTitleStyle,
    headerShadowVisible: false,
    sceneStyle: { backgroundColor: c.background },
  };
}

/** Options for the More tab: carries the unread-notifications badge (count kept by the root layout). */
export function useMoreTabBadge() {
  const { colors: c } = useTheme();
  const count = useUnreadNotifications((s) => s.count);
  return { tabBarBadge: unreadBadgeLabel(count), tabBarBadgeStyle: { backgroundColor: c.signal, color: c.onSignal } };
}
