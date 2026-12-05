/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Five tabs (docs/UX_IA.md §1, approved 2026-12-05): الرئيسية · محتاج إيه؟ · طلباتي ·
 * الرسائل · حسابي. The row mirrors automatically in RTL (Home sits on the right in Arabic).
 * The Store and Projects are Home sections now (`/shop`, `/project`; `/store` and
 * `/projects` redirect). The «الرسائل» tab carries the unread-notifications badge
 * (shared store in core).
 * A tab screen can still tweak its own header with <Tabs.Screen options={…} /> inside its file.
 */

import { Tabs } from 'expo-router';
import {
  Icon,
  unreadBadgeLabel,
  useI18n,
  useTheme,
  useUnreadNotifications,
  useUnreadNotificationsSync,
  type IconName,
} from '@montra/core';

function tabIcon(outline: IconName, filled: IconName) {
  return ({ color, size, focused }: { color: string; size: number; focused: boolean }) => (
    <Icon name={focused ? filled : outline} color={color} size={size} />
  );
}

export default function TabsLayout() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  // Unread notifications (new offers…) surface on the «الرسائل» tab for users without push.
  useUnreadNotificationsSync();
  const unread = useUnreadNotifications((s) => s.count);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.electric,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        headerStyle: { backgroundColor: c.card },
        headerTintColor: c.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.tabs.home'), tabBarIcon: tabIcon('home-outline', 'home') }} />
      <Tabs.Screen name="need" options={{ title: t('nav.tabs.need'), tabBarIcon: tabIcon('compass-outline', 'compass') }} />
      <Tabs.Screen name="requests" options={{ title: t('nav.tabs.requests'), tabBarIcon: tabIcon('receipt-outline', 'receipt') }} />
      <Tabs.Screen
        name="inbox"
        options={{
          title: t('nav.tabs.inbox'),
          tabBarIcon: tabIcon('chatbubbles-outline', 'chatbubbles'),
          tabBarBadge: unreadBadgeLabel(unread),
          tabBarBadgeStyle: { backgroundColor: c.electric, color: c.onElectric },
        }}
      />
      <Tabs.Screen name="account" options={{ title: t('nav.tabs.account'), tabBarIcon: tabIcon('person-outline', 'person') }} />
    </Tabs>
  );
}
