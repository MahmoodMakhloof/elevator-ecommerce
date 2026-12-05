/**
 * OWNER: agent "customer-market" — Home tab (docs/UX_IA.md §1): the gateway.
 * Order matters on a small screen: the camera quick request is reachable
 * without scrolling; then the eight sections, a pending draft, the user's
 * latest activity (signed in), the 3-step explanation, and the verification banner.
 * The cart icon shows in the header once the cart has items; the assistant floats.
 * Guests see everything; sign-in is only asked when sending a request.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs, useFocusEffect } from 'expo-router';
import { Screen, Text, isCustomer, useI18n, useSession } from '@montra/core';
import { hasContent, loadDraft } from '../../src/features/market/draft';
import { DraftBanner, VerifyBanner } from '../../src/features/home/HomeBanners';
import { HomeSections } from '../../src/features/home/HomeSections';
import { HowItWorks } from '../../src/features/home/HowItWorks';
import { HOME_ACTIVITY_KINDS, RecentActivity } from '../../src/features/home/RecentActivity';
import { RequestActions } from '../../src/features/home/RequestActions';
import { useMyActivity } from '../../src/features/orders/activity';
import { CartButton } from '../../src/features/store/components/CartButton';
import { cartCount, useCart } from '../../src/features/store/cart/cartStore';
import { AssistantFab } from '../../src/components/AssistantFab';

export default function HomeScreen() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const activity = useMyActivity(HOME_ACTIVITY_KINDS, signedIn);
  const inCart = useCart((s) => cartCount(s.lines));
  const [hasDraft, setHasDraft] = useState(false);
  const focusedOnce = useRef(false);
  const activityRef = useRef(activity);
  activityRef.current = activity;
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  // The header cart icon appears only with items, so load the device cart here.
  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);

  // Coming back from a request or the form: refresh activity and the draft hint.
  useFocusEffect(
    useCallback(() => {
      loadDraft()
        .then((d) => setHasDraft(hasContent(d)))
        .catch(() => undefined);
      if (focusedOnce.current && signedInRef.current) void activityRef.current.refresh();
      focusedOnce.current = true;
    }, []),
  );

  // Guests and unverified customers (TRADER accounts cannot apply).
  const showVerify = !signedIn || (isCustomer(user) && !user?.proType);

  return (
    <View style={styles.flex}>
      <Tabs.Screen options={{ headerRight: inCart > 0 ? () => <CartButton /> : undefined }} />
      <Screen scroll refreshing={activity.refreshing} onRefresh={signedIn ? () => void activity.refresh() : undefined}>
        <View style={styles.hero}>
          <Text variant="title" accessibilityRole="header">
            {t('home.heroTitle')}
          </Text>
          <Text variant="caption">{t('home.heroSubtitle')}</Text>
        </View>
        <RequestActions />
        <HomeSections />
        {hasDraft ? <DraftBanner /> : null}
        {signedIn ? (
          <RecentActivity items={activity.data?.items} loading={activity.loading} error={activity.error} onRetry={() => void activity.reload()} />
        ) : null}
        <HowItWorks />
        {showVerify ? <VerifyBanner /> : null}
        {/* Room for the floating assistant button. */}
        <View style={styles.fabSpace} />
      </Screen>
      <AssistantFab />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: 4 },
  fabSpace: { height: 56 },
});
