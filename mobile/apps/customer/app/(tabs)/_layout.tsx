/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Five tabs (docs/DESIGN_SYSTEM.md «الشريط السفلي لتطبيق العميل», PR #39 IA):
 * الرئيسية · طلباتي · **اطلب** · الرسائل · حسابي. The centre tab is core's
 * CallTabButton (raised action circle) and opens «ماذا تحتاج؟». The row mirrors
 * in RTL (Home sits on the right in Arabic). The «الرسائل» tab carries the
 * unread-notifications badge (shared store in core). The bar sits on shadow-2
 * (premium ق٢), labels 11 px: active action-text 600, inactive 500.
 * A tab screen can still tweak its own header with <Tabs.Screen options={…} /> inside its file.
 */

import { Tabs } from 'expo-router';
import {
  CallTabButton,
  Icon,
  elevation,
  unreadBadgeLabel,
  useI18n,
  useTabLabelStyle,
  useTheme,
  useUnreadNotifications,
  useUnreadNotificationsSync,
  type IconName,
} from '@montra/core';

function tabIcon(outline: IconName, filled: IconName) {
  return ({ color, focused }: { color: string; size: number; focused: boolean }) => (
    <Icon name={focused ? filled : outline} color={color} size={24} />
  );
}

export default function TabsLayout() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const labelStyle = useTabLabelStyle();
  // Unread notifications (new offers…) surface on the «الرسائل» tab for users without push.
  useUnreadNotificationsSync();
  const unread = useUnreadNotifications((s) => s.count);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.actionText,
        tabBarInactiveTintColor: c.tabInactive,
        tabBarStyle: { backgroundColor: c.card, borderTopWidth: 0, minHeight: 68, ...elevation(2) },
        tabBarLabelStyle: labelStyle,
        headerStyle: { backgroundColor: c.card },
        headerTintColor: c.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.tabs.home'), headerShown: false, tabBarIcon: tabIcon('home-outline', 'home') }} />
      <Tabs.Screen name="requests" options={{ title: t('nav.tabs.requests'), tabBarIcon: tabIcon('clipboard-outline', 'clipboard') }} />
      <Tabs.Screen
        name="need"
        options={{
          title: t('need.title'),
          tabBarLabel: t('nav.tabs.call'),
          tabBarButton: (props: { onPress?: (e?: unknown) => void }) => (
            <CallTabButton label={t('nav.tabs.call')} accessibilityHint={t('need.title')} onPress={() => props.onPress?.()} />
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: t('nav.tabs.inbox'),
          tabBarIcon: tabIcon('chatbubble-outline', 'chatbubble'),
          tabBarBadge: unreadBadgeLabel(unread),
          tabBarBadgeStyle: { backgroundColor: c.action, color: c.onAction },
        }}
      />
      <Tabs.Screen name="account" options={{ title: t('nav.tabs.account'), tabBarIcon: tabIcon('person-outline', 'person') }} />
    </Tabs>
  );
}
