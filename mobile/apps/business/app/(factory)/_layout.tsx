/**
 * OWNER: foundation — feature agents must not edit (use mobile/CHANGE_REQUESTS.md).
 * Cabin-factory mode tabs. Detail screens live in app/factory/** and app/account/**.
 */

import { Tabs } from 'expo-router';
import { useI18n } from '@montra/core';
import { useModeGuard } from '../../src/lib/mode';
import { tabIcon, useMoreTabBadge, useTabScreenOptions } from '../../src/lib/tabs';

export default function FactoryTabsLayout() {
  const { t } = useI18n();
  const screenOptions = useTabScreenOptions();
  const moreBadge = useMoreTabBadge();
  const redirect = useModeGuard('factory');
  if (redirect) return redirect;

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="cabin-orders" options={{ title: t('nav.tabs.cabinOrders'), tabBarIcon: tabIcon('clipboard-outline', 'clipboard') }} />
      <Tabs.Screen name="catalog" options={{ title: t('nav.tabs.catalog'), tabBarIcon: tabIcon('albums-outline', 'albums') }} />
      <Tabs.Screen name="finance" options={{ title: t('nav.tabs.finance'), tabBarIcon: tabIcon('wallet-outline', 'wallet') }} />
      <Tabs.Screen name="more" options={{ title: t('nav.tabs.more'), tabBarIcon: tabIcon('menu-outline', 'menu'), ...moreBadge }} />
    </Tabs>
  );
}
