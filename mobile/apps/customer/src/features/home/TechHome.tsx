/**
 * S-Tech — the technician's Home: what earns first. RoleHero (greeting, «فني موثّق» + PRO,
 * one field for parts and fault codes with «المساعد» beside it, four shortcuts with the
 * number of waiting jobs on the first), then the offers on my requests (HomeOffers) and
 * «شغل قريب منك», both on the first screen. Under them «بانتظار إجابتك» and the platform
 * tools once (HomeFeatures without the «technicians» card).
 */

import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Badge, Text, localizedName, useI18n, useSession, useTheme } from '@montra/core';
import { HomeOffers, entryOfRequest } from './HomeOffers';
import { RoleHero } from './RoleHero';
import { AnswersBanner, DraftBanner, VerifyBanner } from './HomeBanners';
import { HomeFeatures } from './HomeFeatures';
import { NearbyJobs } from './NearbyJobs';
import { firstName, greetingKey, type RoleHome } from './useRoleHome';

export function TechHome({ home, hasDraft }: { home: RoleHome; hasDraft: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  const name = firstName(user?.name);
  const origin = home.tech.data?.nearbyJobs?.origin;
  const city = origin ? localizedName(origin, locale) : null;
  const status = home.verified ? t('roleHome.tech.verified') : home.pending ? t('roleHome.tech.pending') : t('roleHome.tech.role');

  const h = (key: string) => t(`roleHome.hero.${key}`);
  const jobsHref = home.tech.data?.nearbyJobs ? '/provider' : home.verified ? '/provider/profile' : '/settings/verification';

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
      refreshControl={home.signedIn ? <RefreshControl refreshing={home.requests.refreshing} onRefresh={() => void home.refresh()} tintColor={c.action} colors={[c.action]} /> : undefined}
    >
      <RoleHero
        title={name ? t(`roleHome.greeting.${greetingKey()}`, { name }) : t(`roleHome.greetingNoName.${greetingKey()}`)}
        badge={
          <>
            <Text variant="small" style={[styles.status, { color: c.onInkMuted }]} numberOfLines={1}>
              {city ? `${status} · ${city}` : status}
            </Text>
            {home.verified ? <Badge label={t('onboarding.pro')} tone="onInk" size="sm" /> : null}
          </>
        }
        actions={[
          home.verified || home.pending
            ? { href: jobsHref, label: h('jobs'), icon: 'construct-outline', count: home.tech.data?.nearbyJobs?.items.filter((j) => !j.offered).length }
            : { href: '/settings/verification', label: h('verify'), icon: 'shield-checkmark-outline' },
          { href: '/request/new', label: h('part'), icon: 'camera-outline' },
          { href: '/fault-codes', label: h('faults'), icon: 'hardware-chip-outline' },
          { href: '/shop', label: h('store'), icon: 'storefront-outline' },
        ]}
        searchPlaceholder={h('searchTech')}
      />

      <View style={styles.body}>
        {hasDraft ? <DraftBanner /> : null}
        {home.signedIn ? (
          <HomeOffers loading={home.requests.loading || home.tech.loading} entries={home.needsReply.map((r) => entryOfRequest(r, home.newOffers[r.id]))} waiting={home.open[0]} />
        ) : null}
        {!home.verified && !home.pending ? <VerifyBanner /> : null}
        {home.signedIn ? <NearbyJobs tech={home.tech} /> : null}
        <AnswersBanner />
        <HomeFeatures exclude={['techs']} inset={16} />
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
