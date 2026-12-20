/**
 * S-Customer — the building owner's / guest's Home, unified with the web home v11
 * (frontend-client/components/home/HomeContent.tsx): one job per section, each message
 * said once (audit: app-home-audit.md).
 *
 *   header      wordmark · cart (with items) · bell (signed in) or «تسجيل الدخول»
 *   1 hero      the promise (only title), search, «اطلب عروض أسعار» + photo / voice, one free line
 *   2 draft     the unsent draft banner
 *   3 activity  open requests (needing a reply first) and active store orders — only if any
 *               (+ «شغل قريب منك» for an owner who also has a provider profile: declaredRole decides the Home),
 *               then «بانتظار إجابتك» when questions wait (AnswersBanner)
 *   4–5 browse  categories, featured products, brands (HomeDiscover)
 *   6 platform  tenders, cabin studio, technicians, used, guides — one card each (HomeFeatures)
 *   7 trust     real numbers, client logos, rating — only what exists (HomeTrust)
 *   8 join      trader / factory → business app; technician / company → verification (HomeJoin)
 *
 * Year-1 truth: Montra does not install or maintain; verified technicians and companies
 * send their own offers; cabins are made by the factory and installed by the customer's
 * technician; there are no service fees. The floating assistant stays (AssistantFab).
 * Spacing: 24 between sections, 12 inside (ق٣); one card style (core Card, shadow-1).
 */

import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Rise, Text, useI18n, useTheme } from '@montra/core';
import { useRequireAuth } from '../../lib/auth';
import { CartButton } from '../store/components/CartButton';
import { BellButton } from './HomeParts';
import { AnswersBanner, DraftBanner } from './HomeBanners';
import { HomeActivity } from './HomeActivity';
import { HomeDiscover } from './HomeDiscover';
import { HomeFeatures } from './HomeFeatures';
import { HomeHero } from './HomeHero';
import { HomeTools } from './HomeTools';
import { HomeJoin } from './HomeJoin';
import { HomeTrust } from './HomeTrust';
import { NearbyJobs } from './NearbyJobs';
import type { RoleHome } from './useRoleHome';

const INSET = 20;

export function CustomerHome({ home, hasDraft, inCart }: { home: RoleHome; hasDraft: boolean; inCart: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const requireAuth = useRequireAuth();

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
      refreshControl={home.signedIn ? <RefreshControl refreshing={home.requests.refreshing} onRefresh={() => void home.refresh()} tintColor={c.action} colors={[c.action]} /> : undefined}
    >
      <View style={styles.top}>
        <View style={styles.header}>
          <Text variant="subheading" style={{ color: c.ink }}>
            {t('onboarding.brand')}
          </Text>
          <View style={styles.headerEnd}>
            {inCart > 0 ? <CartButton /> : null}
            {home.signedIn ? (
              <BellButton />
            ) : (
              <Button label={t('roleHome.customer.signIn')} variant="outline" size="sm" onPress={() => requireAuth()} style={styles.signIn} />
            )}
          </View>
        </View>
        <HomeHero />
      </View>

      {hasDraft ? <DraftBanner /> : null}
      <HomeActivity home={home} inset={INSET} />
      {/* An OWNER who also runs a provider profile keeps this Home and gets its jobs here (v11 roles). */}
      {home.providerExtras ? <NearbyJobs tech={home.tech} /> : null}
      {/* Under the activity, not above it (web parity, 2026-12-19). */}
      <AnswersBanner />

      <Rise index={4}>
        <HomeDiscover inset={INSET} />
      </Rise>
      <HomeTools />
      <HomeFeatures inset={INSET} />
      <HomeTrust inset={INSET} />
      <HomeJoin />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: INSET, paddingBottom: 88, gap: 24 },
  top: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  signIn: { minHeight: 44 },
});
