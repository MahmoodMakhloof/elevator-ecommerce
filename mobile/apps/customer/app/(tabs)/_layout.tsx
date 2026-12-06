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
  useFontStyle,
  useHeaderTitleStyle,
  useTabLabelStyle,
  useTheme,
  useUnreadNotifications,
  useUnreadNotificationsSync,
  type CallTabButtonProps,
  type IconName,
} from '@montra/core';

/** The subset of the bottom tab bar's `tabBarButton` props the call tab forwards. */
interface TabButtonProps {
  onPress?: (e: Parameters<CallTabButtonProps['onPress']>[0]) => void;
  onLongPress?: (e: Parameters<CallTabButtonProps['onPress']>[0]) => void;
  accessibilityState?: CallTabButtonProps['accessibilityState'];
  accessibilityRole?: CallTabButtonProps['accessibilityRole'];
  role?: string;
  'aria-selected'?: boolean;
  testID?: string;
}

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
  const headerTitleStyle = useHeaderTitleStyle();
  const badgeFont = useFontStyle()('700');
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
        headerTitleStyle,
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
          // Forward the tab bar's event, role and selected state (screen readers announce «tab, selected»).
          tabBarButton: (props: TabButtonProps) => (
            <CallTabButton
              label={t('nav.tabs.call')}
              accessibilityHint={t('need.title')}
              accessibilityState={props.accessibilityState ?? (props['aria-selected'] !== undefined ? { selected: !!props['aria-selected'] } : undefined)}
              accessibilityRole={props.accessibilityRole ?? (props.role === 'tab' ? 'tab' : undefined)}
              testID={props.testID}
              onPress={(e) => props.onPress?.(e)}
              onLongPress={(e) => props.onLongPress?.(e)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: t('nav.tabs.inbox'),
          tabBarIcon: tabIcon('chatbubble-outline', 'chatbubble'),
          tabBarBadge: unreadBadgeLabel(unread),
          tabBarBadgeStyle: { backgroundColor: c.action, color: c.onAction, fontSize: 11, ...badgeFont },
        }}
      />
      <Tabs.Screen name="account" options={{ title: t('nav.tabs.account'), tabBarIcon: tabIcon('person-outline', 'person') }} />
    </Tabs>
  );
}
