/** OWNER: foundation. Shared tab-bar styling for the trader and factory groups. */

import { create } from 'zustand';
import { Icon, onBeforeSignOut, unreadBadgeLabel, useFontStyle, useHeaderTitleStyle, useTabLabelStyle, useTheme, type IconName } from '@montra/core';

export function tabIcon(outline: IconName, filled: IconName) {
  // The tab bar passes a ColorValue; ours are always theme strings. 24 = premium bar size
  // (the bar's own `size` is 25 on iOS / 24 on Android). Line glyphs: focus shows by colour.
  return ({ color, focused }: { color: unknown; size: number; focused: boolean }) => (
    <Icon name={focused ? filled : outline} color={typeof color === 'string' ? color : undefined} size={24} />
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

/** How many inbox items wait for the user's answer; the inbox screen keeps it current. */
export const useInboxCount = create<{ count: number; set: (count: number) => void }>()((set) => ({
  count: 0,
  set: (count) => set({ count }),
}));
onBeforeSignOut(() => useInboxCount.getState().set(0));

/** Options for the «الصندوق» tab: the waiting-for-you count as its badge. */
export function useInboxTabBadge() {
  const { colors: c } = useTheme();
  const count = useInboxCount((s) => s.count);
  const badgeFont = useFontStyle()('700');
  return { tabBarBadge: unreadBadgeLabel(count), tabBarBadgeStyle: { backgroundColor: c.signal, color: c.onSignal, fontSize: 11, ...badgeFont } };
}
