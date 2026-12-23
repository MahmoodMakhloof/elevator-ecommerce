/**
 * The next start step, as one line at the top of «الصندوق» until all three are done
 * (docs/UX_IA.md §2): name and sign-in phone → first product → notifications. The three-row
 * checklist pushed the requests off the first screen; one step at a time does the same job.
 * Uses data the app already has:
 *   - profile: a name and a linked sign-in phone (both set from «الإعدادات»);
 *   - first product: trader → at least one listing (GET /supplier/listings, 1 row);
 *     factory → at least one priced cabin option (the price book);
 *   - notifications: the OS permission (granting it registers the device).
 * Hidden while any answer is still unknown, so it never flashes for a finished account.
 */

import { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Icon, Text, cabinApi, registerForPushNotifications, traderApi, useApi, useI18n, useSession, useTheme, type BusinessMode, type IconName } from '@montra/core';

type Step = 'profile' | 'product' | 'notifications';
const STEPS: Step[] = ['profile', 'product', 'notifications'];
const ICONS: Record<Step, IconName> = { profile: 'person-outline', product: 'cube-outline', notifications: 'notifications-outline' };

export function StartStep({ mode }: { mode: Exclude<BusinessMode, 'unsupported'> }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  const [pushGranted, setPushGranted] = useState<boolean | null>(null);
  const product = useApi(
    async (signal) =>
      mode === 'trader'
        ? (await traderApi.listListingsPage({ page: 1, limit: 1 }, signal)).total > 0
        : (await cabinApi.getPriceBook(signal)).groups.some((g) => g.pricedCount > 0),
    [mode],
  );

  const checkPush = useCallback(() => {
    Notifications.getPermissionsAsync()
      .then((p) => setPushGranted(p.status === 'granted'))
      .catch(() => setPushGranted(null));
  }, []);

  // Back from settings / adding a product / the OS settings: re-read the answers quietly.
  const refreshProduct = useRef(product.refresh);
  refreshProduct.current = product.refresh;
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      checkPush();
      if (firstFocus.current) firstFocus.current = false;
      else void refreshProduct.current();
    }, [checkPush]),
  );

  const done: Record<Step, boolean | null> = {
    profile: !!user?.name?.trim() && !!user?.loginPhone,
    product: product.data ?? null,
    notifications: pushGranted,
  };
  const next = STEPS.find((s) => !done[s]);
  if (!next || STEPS.some((s) => done[s] === null)) return null;

  const enableNotifications = async () => {
    const result = await registerForPushNotifications().catch(() => null);
    // Refused before: the OS will not ask again, only its settings can turn it on.
    if (result?.status === 'denied') await Linking.openSettings().catch(() => undefined);
    checkPush();
  };
  const go: Record<Step, () => void> = {
    profile: () => router.push('/account/settings'),
    // A new shop prices many items at once from the Montra catalog; one by one stays in «منتجاتي».
    product: () => router.push((mode === 'trader' ? { pathname: '/trader/products/bulk', params: { add: 'catalog' } } : '/(factory)/catalog') as Href),
    notifications: () => void enableNotifications(),
  };

  const line = t(`business.start.${next}.${mode === 'factory' ? 'lineFactory' : 'line'}`);
  const action = t(`business.start.${next}.action`);
  return (
    <Pressable
      onPress={go[next]}
      accessibilityRole="button"
      accessibilityLabel={`${line}. ${action}`}
      style={({ pressed }) => [styles.row, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md, opacity: pressed ? 0.85 : 1 }]}
      testID={`start-${next}`}
    >
      <Icon name={ICONS[next]} size={20} color={c.actionText} />
      <Text variant="label" style={styles.line}>
        {line}
      </Text>
      <Text variant="label" style={[styles.action, { color: c.actionText }]}>
        {action}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  line: { flex: 1 },
  action: { fontWeight: '700' },
});
