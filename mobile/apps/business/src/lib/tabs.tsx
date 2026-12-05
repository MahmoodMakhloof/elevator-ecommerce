/** OWNER: foundation. Shared tab-bar styling for the trader and factory groups. */

import { create } from 'zustand';
import { Icon, onBeforeSignOut, unreadBadgeLabel, useTheme, type IconName } from '@montra/core';

export function tabIcon(outline: IconName, filled: IconName) {
  // The tab bar passes a ColorValue; ours are always theme strings.
  return ({ color, size, focused }: { color: unknown; size: number; focused: boolean }) => (
    <Icon name={focused ? filled : outline} color={typeof color === 'string' ? color : undefined} size={size} />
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
  return { tabBarBadge: unreadBadgeLabel(count), tabBarBadgeStyle: { backgroundColor: c.danger, color: c.onDanger } };
}
