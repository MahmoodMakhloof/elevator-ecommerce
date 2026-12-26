/**
 * S-Tech — the technician's Home. RoleHero (greeting, «فني موثّق» + PRO, one field for parts and fault codes with
 * «المساعد» beside it, and the four things he opens every day: jobs with their number, the guide, the fault codes, asking
 * for a part), then what earns first: the offers on my requests (HomeOffers), one line about the verification while there
 * is none, and «شغل قريب منك». Under them the maintenance guide (HomeGuide: the lift in 3D and its parts), «بانتظار
 * إجابتك», the parts to buy by category and the other tools (HomeFeatures).
 */

import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Badge, HomeGuide, Text, isServiceProvider, localizedName, useI18n, useSession, useTheme } from '@montra/core';
import { VerifyCard } from '../account/VerifyCard';
import { motionLoading } from './HomeActivity';
import { HomeOffers, entriesOf } from './HomeOffers';
import { RoleHero } from './RoleHero';
import { homeGuide } from '../services/guideNav';
import { AnswersBanner, DraftBanner } from './HomeBanners';
import { HomeDiscover, type DiscoverBlock } from './HomeDiscover';
import { HomeFeatures } from './HomeFeatures';
import { NearbyJobs } from './NearbyJobs';
import { firstName, greetingKey, type RoleHome } from './useRoleHome';

/** He buys by part: the categories, then what is chosen for the store's front. */
const PARTS: DiscoverBlock[] = ['categories', 'featured'];

export function TechHome({ home, hasDraft }: { home: RoleHome; hasDraft: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  const name = firstName(user?.name);
  const origin = home.tech.data?.nearbyJobs?.origin;
  const city = origin ? localizedName(origin, locale) : null;
  const verified = home.pro.state === 'verified';
  const status = verified ? t('roleHome.tech.verified') : home.pro.state === 'pending' ? t('roleHome.tech.pending') : t('roleHome.tech.role');

  const h = (key: string) => t(`roleHome.hero.${key}`);
  const offers = entriesOf(home.motion.reply, home.newOffers);

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={home.requests.refreshing} onRefresh={() => void home.refresh()} tintColor={c.action} colors={[c.action]} />}
    >
      <RoleHero
        title={name ? t(`roleHome.greeting.${greetingKey()}`, { name }) : t(`roleHome.greetingNoName.${greetingKey()}`)}
        badge={
          <>
            <Text variant="small" style={[styles.status, { color: c.onInkMuted }]} numberOfLines={1}>
              {city ? `${status} · ${city}` : status}
            </Text>
            {verified ? <Badge label={t('onboarding.pro')} tone="onInk" size="sm" /> : null}
          </>
        }
        actions={[
          { href: '/provider', label: h('jobs'), icon: 'construct-outline', count: home.tech.data?.nearbyJobs?.items.filter((j) => !j.offered).length },
          { href: '/guides', label: h('guide'), icon: 'book-outline' },
          { href: '/fault-codes', label: h('faults'), icon: 'hardware-chip-outline' },
          { href: '/request/new', label: h('part'), icon: 'camera-outline' },
        ]}
        searchPlaceholder={h('searchTech')}
      />

      <View style={styles.body}>
        {hasDraft ? <DraftBanner /> : null}
        <HomeOffers loading={motionLoading(home) || home.tech.loading} entries={offers} waiting={home.motion.running[0]} />
        <VerifyCard pro={home.pro} quiet={offers.length > 0} compact />
        {verified || isServiceProvider(user) ? <NearbyJobs tech={home.tech} /> : null}
        <HomeGuide reader="technician" go={homeGuide} inset={16} />
        <AnswersBanner />
        <HomeDiscover blocks={PARTS} inset={16} />
        <HomeFeatures role="TECHNICIAN" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 28 },
  status: { fontSize: 14, flexShrink: 1 },
  body: { padding: 16, paddingTop: 20, gap: 24 },
});
