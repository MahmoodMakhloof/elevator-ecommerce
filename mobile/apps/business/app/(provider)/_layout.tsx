/**
 * OWNER: agent "PROVIDERS". «خدمات» mode tabs (verified technicians and
 * companies: User.proType + proVerifiedAt, or a ServiceProviderProfile; no
 * TraderProfile). Detail screens live in app/provider/** so they push over the tabs.
 */

import { Tabs } from 'expo-router';
import { useI18n } from '@montra/core';
import { useModeGuard } from '../../src/lib/mode';
import { tabIcon, useMoreTabBadge, useTabScreenOptions } from '../../src/lib/tabs';

export default function ProviderTabsLayout() {
  const { t } = useI18n();
  const screenOptions = useTabScreenOptions();
  const moreBadge = useMoreTabBadge();
  const redirect = useModeGuard('provider');
  if (redirect) return redirect;

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="jobs" options={{ title: t('provider.tabs.jobs'), tabBarIcon: tabIcon('construct-outline', 'construct') }} />
      <Tabs.Screen name="profile" options={{ title: t('provider.tabs.profile'), tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }} />
      <Tabs.Screen name="more" options={{ title: t('provider.tabs.more'), tabBarIcon: tabIcon('menu-outline', 'menu'), ...moreBadge }} />
    </Tabs>
  );
}
