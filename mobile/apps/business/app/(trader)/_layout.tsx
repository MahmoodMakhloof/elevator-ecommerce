/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Trader mode tabs (docs/UX_IA.md §2): الصندوق · منتجاتي وأسعاري · الفلوس · الفريق · حسابي.
 * The team role hides tabs (SALES: no money, no team; ACCOUNTS: no products, no team).
 * Detail and full-list screens live outside the group (app/trader/**, app/account/**…)
 * so they push over the tab bar.
 */

import { Tabs } from 'expo-router';
import { useI18n } from '@montra/core';
import { useModeGuard } from '../../src/lib/mode';
import { tabIcon, useInboxTabBadge, useTabScreenOptions } from '../../src/lib/tabs';
import { canSeeTab, useTeamRole, type BusinessTab } from '../../src/lib/teamRole';

export default function TraderTabsLayout() {
  const { t } = useI18n();
  const screenOptions = useTabScreenOptions();
  const inboxBadge = useInboxTabBadge();
  const { role } = useTeamRole();
  const redirect = useModeGuard('trader');
  if (redirect) return redirect;
  const visible = (tab: BusinessTab) => (canSeeTab(role, tab) ? {} : { href: null });

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="inbox" options={{ title: t('nav.tabs.inbox'), tabBarIcon: tabIcon('file-tray-full-outline', 'file-tray-full'), ...inboxBadge }} />
      <Tabs.Screen name="products" options={{ title: t('nav.tabs.products'), tabBarIcon: tabIcon('cube-outline', 'cube'), ...visible('products') }} />
      <Tabs.Screen name="finance" options={{ title: t('nav.tabs.finance'), tabBarIcon: tabIcon('wallet-outline', 'wallet'), ...visible('finance') }} />
      <Tabs.Screen name="team" options={{ title: t('nav.tabs.team'), tabBarIcon: tabIcon('people-outline', 'people'), ...visible('team') }} />
      <Tabs.Screen name="account" options={{ title: t('nav.tabs.account'), tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
