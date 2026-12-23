/**
 * OWNER: agent "customer-market" — Home tab, role-aware (docs/design/montra-v2 S-*):
 *   technician → S-Tech (TechHome), company → S-Company (CompanyHome),
 *   building owner / guest → S-Customer (CustomerHome).
 * Signed in, the role is the server's declaredRole (Settings › Profile «ما الذي يصفك؟»;
 * OWNER or none → S-Customer); a guest's is the A-Welcome answer kept on the device
 * (src/features/onboarding/role.ts, v11 roles).
 * Every Home shows each platform tool once (HomeFeatures, v11 dedupe) and keeps the
 * unsent draft banner. The floating assistant stays on the technician and company Homes;
 * the customer Home has «المساعد» in its search field. First launch (guest, never asked)
 * opens A-Welcome once.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Tabs, useFocusEffect, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession, useTheme } from '@montra/core';
import { hasContent, loadDraft } from '../../src/features/market/draft';
import { CompanyHome } from '../../src/features/home/CompanyHome';
import { CustomerHome } from '../../src/features/home/CustomerHome';
import { TechHome } from '../../src/features/home/TechHome';
import { useRoleHome } from '../../src/features/home/useRoleHome';
import { FocusedStatusBar } from '../../src/features/market/useScreenFocused';
import { useAppRole } from '../../src/features/onboarding/role';
import { launchedFromLink } from '../../src/features/onboarding/coldStart';
import { cartCount, useCart } from '../../src/features/store/cart/cartStore';
import { AssistantFab } from '../../src/components/AssistantFab';

export default function HomeScreen() {
  const home = useRoleHome();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const status = useSession((s) => s.status);
  const roleHydrated = useAppRole((s) => s.hydrated);
  const welcomeSeen = useAppRole((s) => s.welcomeSeen);
  const inCart = useCart((s) => cartCount(s.lines));
  const [hasDraft, setHasDraft] = useState(false);
  const focusedOnce = useRef(false);
  const homeRef = useRef(home);
  homeRef.current = home;
  // Technician and company Homes open on the navy RoleHero band: light status bar.
  const inkHeader = home.role === 'TECHNICIAN' || home.role === 'COMPANY';

  // The header cart icon appears only with items, so load the device cart here.
  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);

  // First launch as a guest: ask «من أنت؟» once (A-Welcome); «لاحقًا» keeps browsing.
  // A cold start from a link or a push goes where it was sent: no welcome this launch (asked next time).
  useEffect(() => {
    if (status !== 'signedOut' || !roleHydrated || welcomeSeen) return;
    let live = true;
    void launchedFromLink().then((fromLink) => {
      if (!live || fromLink || useAppRole.getState().welcomeSeen) return;
      useAppRole.getState().markWelcomeSeen();
      router.push('/(auth)/welcome' as Href);
    });
    return () => {
      live = false;
    };
  }, [status, roleHydrated, welcomeSeen]);

  // Coming back: refresh the requests and the draft hint; the ink header wants light status-bar icons.
  useFocusEffect(
    useCallback(() => {
      loadDraft()
        .then((d) => setHasDraft(hasContent(d)))
        .catch(() => undefined);
      if (focusedOnce.current && homeRef.current.signedIn) void homeRef.current.refresh();
      focusedOnce.current = true;
    }, []),
  );

  return (
    <View style={styles.flex}>
      <Tabs.Screen options={{ headerShown: false }} />
      {inkHeader ? <FocusedStatusBar style="light" /> : null}
      {home.role === 'TECHNICIAN' ? (
        <TechHome home={home} hasDraft={hasDraft} />
      ) : home.role === 'COMPANY' ? (
        <CompanyHome home={home} hasDraft={hasDraft} />
      ) : (
        <CustomerHome home={home} hasDraft={hasDraft} inCart={inCart} />
      )}
      {/* Solid status-bar backdrop: scrolled content no longer slides under the clock and icons. */}
      <View pointerEvents="none" style={[styles.statusBackdrop, { height: insets.top, backgroundColor: inkHeader ? c.ink : c.background }]} />
      {inkHeader ? <AssistantFab /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  statusBackdrop: { position: 'absolute', top: 0, start: 0, end: 0 },
});
