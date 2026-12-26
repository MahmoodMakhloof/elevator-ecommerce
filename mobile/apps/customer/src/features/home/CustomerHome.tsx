/**
 * S-Customer — the building owner's / guest's Home: what waits for the customer first, then
 * the ways to start something new, then the catalogue. One job per section, each message
 * said once.
 *
 *   header      Montra logo (core MontraLogo) · cart (with items) · bell (signed in) or «تسجيل الدخول»
 *   1 hero      greeting and what changed (guest: the promise and the reassurance line), then one
 *               field: search + «المساعد» (HomeSearch; no floating assistant on this Home)
 *   2 draft     the unsent draft banner
 *   3 activity  «يحتاج ردك», else «طلباتك الجارية» (HomeActivityTop) — only if any
 *   4 needs     «ماذا تحتاج اليوم؟»: four tiles and three quick links (HomeNeeds)
 *   5 running   «طلباتك الجارية» when 3 showed replies; «شغل قريب منك» for an owner who also has a
 *               provider profile (declaredRole decides the Home); then «بانتظار إجابتك» (AnswersBanner)
 *   6 trouble   «مصعدك فيه مشكلة؟»: the complaint in everyday words, each a few questions from its cause (HomeGuide)
 *   7 browse    categories, featured products, brands (HomeDiscover), then the free tools
 *   8 trust     real numbers, client logos, rating — only what exists (HomeTrust)
 *   9 join      trader / factory → business app; technician / company → onboarding or verification
 *               (HomeJoin; not for a declared building owner)
 *
 * Year-1 truth: Montra does not install or maintain; verified technicians and companies
 * send their own offers; cabins are made by the factory and installed by the customer's
 * technician; there are no service fees.
 * Spacing: 24 between sections, 12 inside (ق٣); one card style (core Card, shadow-1).
 */

import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, HomeGuide, MontraLogo, Rise, useI18n, useSession, useTheme } from '@montra/core';
import { useRequireAuth } from '../../lib/auth';
import { homeGuide } from '../services/guideNav';
import { CartButton } from '../store/components/CartButton';
import { BellButton } from './HomeParts';
import { AnswersBanner, DraftBanner } from './HomeBanners';
import { HomeActivityTop, RunningCard } from './HomeActivity';
import { HomeDiscover } from './HomeDiscover';
import { HomeHero } from './HomeHero';
import { HomeNeeds } from './HomeNeeds';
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
  const user = useSession((s) => s.user);

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
      refreshControl={home.signedIn ? <RefreshControl refreshing={home.requests.refreshing} onRefresh={() => void home.refresh()} tintColor={c.action} colors={[c.action]} /> : undefined}
    >
      <View style={styles.top}>
        <View style={styles.header}>
          <MontraLogo height={24} />
          <View style={styles.headerEnd}>
            {inCart > 0 ? <CartButton /> : null}
            {home.signedIn ? (
              <BellButton />
            ) : (
              <Button label={t('roleHome.customer.signIn')} variant="outline" size="sm" onPress={() => requireAuth()} style={styles.signIn} />
            )}
          </View>
        </View>
        <HomeHero home={home} />
      </View>

      {hasDraft ? <DraftBanner /> : null}
      <HomeActivityTop home={home} />
      <HomeNeeds />
      {home.motion.reply.length ? <RunningCard entries={home.motion.running} /> : null}
      {/* An OWNER who also runs a provider profile keeps this Home and gets its jobs here (v11 roles). */}
      {home.providerExtras ? <NearbyJobs tech={home.tech} /> : null}
      {/* Under the activity, not above it (web parity, 2026-12-19). */}
      <AnswersBanner />

      <HomeGuide reader="owner" go={homeGuide} inset={INSET} />

      <Rise index={4}>
        <HomeDiscover inset={INSET} />
      </Rise>
      <HomeTools />
      <HomeTrust inset={INSET} />
      {/* Somebody who said they are a building owner has nothing to join; the account tab keeps the way in. */}
      {user?.declaredRole === 'OWNER' ? null : <HomeJoin />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: INSET, paddingBottom: 32, gap: 24 },
  top: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  signIn: { minHeight: 44 },
});
