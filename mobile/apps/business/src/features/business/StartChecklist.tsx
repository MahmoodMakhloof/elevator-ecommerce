/**
 * «خطوات البداية» at the top of «الصندوق» until all three are done
 * (docs/UX_IA.md §2): complete your profile → add your first product → turn on
 * notifications. Uses data the app already has:
 *   - profile: a name and a linked sign-in phone (both set from «الإعدادات»);
 *   - first product: trader → at least one listing (GET /supplier/listings, 1 row);
 *     factory → at least one priced cabin option (the price book);
 *   - notifications: the OS permission (granting it registers the device).
 * Hidden while any answer is still unknown, so it never flashes for a finished account.
 */

import { useCallback, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import {
  Card,
  Divider,
  Icon,
  ListItem,
  Text,
  cabinApi,
  registerForPushNotifications,
  traderApi,
  useApi,
  useI18n,
  useSession,
  useTheme,
  type BusinessMode,
} from '@montra/core';

type Step = 'profile' | 'product' | 'notifications';

export function StartChecklist({ mode }: { mode: Exclude<BusinessMode, 'unsupported'> }) {
  const { t } = useI18n();
  const theme = useTheme();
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
  const steps: Step[] = ['profile', 'product', 'notifications'];
  if (steps.some((s) => done[s] === null) || steps.every((s) => done[s])) return null;

  const enableNotifications = async () => {
    const result = await registerForPushNotifications().catch(() => null);
    // Refused before: the OS will not ask again, only its settings can turn it on.
    if (result?.status === 'denied') await Linking.openSettings().catch(() => undefined);
    checkPush();
  };

  const go: Record<Step, () => void> = {
    profile: () => router.push('/account/settings'),
    product: () => router.push((mode === 'trader' ? '/trader/products/new' : '/(factory)/catalog') as Href),
    notifications: () => void enableNotifications(),
  };

  const count = steps.filter((s) => done[s]).length;

  return (
    <Card padded={false}>
      <View style={[styles.head, { padding: theme.spacing.md }]}>
        <Text variant="heading" style={styles.flex}>
          {t('business.start.title')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('business.start.progress', { done: count, total: steps.length })}
        </Text>
      </View>
      {steps.map((s) => (
        <View key={s}>
          <Divider inset={48} />
          <ListItem
            leading={
              <Icon
                name={done[s] ? 'checkmark-circle' : 'ellipse-outline'}
                size={24}
                color={done[s] ? theme.colors.success : theme.colors.textMuted}
              />
            }
            title={t(`business.start.steps.${s}.${mode === 'factory' && s === 'product' ? 'titleFactory' : 'title'}`)}
            subtitle={done[s] ? t('business.start.done') : t(`business.start.steps.${s}.${mode === 'factory' && s === 'product' ? 'hintFactory' : 'hint'}`)}
            onPress={done[s] ? undefined : go[s]}
            chevron={!done[s]}
          />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
