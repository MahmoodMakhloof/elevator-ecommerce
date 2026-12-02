/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Trader mode tabs. Detail screens live outside the group (app/trader/**) so
 * they push over the tab bar.
 */

import { Tabs } from 'expo-router';
import { useI18n } from '@montra/core';
import { useModeGuard } from '../../src/lib/mode';
import { tabIcon, useMoreTabBadge, useTabScreenOptions } from '../../src/lib/tabs';

export default function TraderTabsLayout() {
  const { t } = useI18n();
  const screenOptions = useTabScreenOptions();
  const moreBadge = useMoreTabBadge();
  const redirect = useModeGuard('trader');
  if (redirect) return redirect;

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="market" options={{ title: t('nav.tabs.market'), tabBarIcon: tabIcon('flash-outline', 'flash') }} />
      <Tabs.Screen name="orders" options={{ title: t('nav.tabs.orders'), tabBarIcon: tabIcon('bag-handle-outline', 'bag-handle') }} />
      <Tabs.Screen name="products" options={{ title: t('nav.tabs.products'), tabBarIcon: tabIcon('cube-outline', 'cube') }} />
      <Tabs.Screen name="finance" options={{ title: t('nav.tabs.finance'), tabBarIcon: tabIcon('wallet-outline', 'wallet') }} />
      <Tabs.Screen name="more" options={{ title: t('nav.tabs.more'), tabBarIcon: tabIcon('menu-outline', 'menu'), ...moreBadge }} />
    </Tabs>
  );
}
