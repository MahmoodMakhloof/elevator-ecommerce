/**
 * S-Tech — the technician's Home (web RoleHero parity, 2026-12-20): RoleHero (a photo
 * under a navy veil: greeting, «فني موثّق» + PRO, the assistant with a technician's hint;
 * a white card with three live numbers and four shortcuts: job requests, ask for a part,
 * fault codes, store). Then «يحتاج ردك», «شغل قريب منك», «بانتظار إجابتك» (moved under
 * the hero's content, as on the web), and the platform tools once (HomeFeatures without
 * the «technicians» card).
 */

import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Badge, Text, localizedName, useI18n, useSession, useTheme } from '@montra/core';
import { NeedsReplySection } from './HomeParts';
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
            <Text variant="small" style={{ color: c.onInkMuted }} numberOfLines={1}>
              {city ? `${status} · ${city}` : status}
            </Text>
            {home.verified ? <Badge label={t('onboarding.pro')} tone="onInk" size="sm" /> : null}
          </>
        }
        stats={
          home.signedIn
            ? [
                { value: home.tech.loading ? undefined : home.tech.data?.nearbyJobs?.items.length ?? 0, label: h('statJobs'), href: jobsHref, hot: true },
                { value: home.requests.loading ? undefined : Object.values(home.newOffers).reduce((n, x) => n + x, 0), label: h('statNewOffers'), href: '/requests', hot: true },
                { value: home.requests.loading ? undefined : home.open.length, label: h('statOpen'), href: '/requests' },
              ]
            : undefined
        }
        actions={[
          home.verified || home.pending
            ? { href: jobsHref, label: h('jobs'), icon: 'construct-outline' }
            : { href: '/settings/verification', label: h('verify'), icon: 'shield-checkmark-outline' },
          { href: '/request/new', label: h('part'), icon: 'camera-outline' },
          { href: '/fault-codes', label: h('faults'), icon: 'hardware-chip-outline' },
          { href: '/shop', label: h('store'), icon: 'storefront-outline' },
        ]}
        askPlaceholder={h('askTech')}
      />

      <View style={styles.body}>
        {hasDraft ? <DraftBanner /> : null}
        {home.signedIn ? (
          <NeedsReplySection loading={home.requests.loading} needsReply={home.needsReply} open={home.open} newOffers={home.newOffers} startIndex={1} />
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
  content: { flexGrow: 1, paddingBottom: 88 },
  body: { padding: 16, paddingTop: 20, gap: 24 },
});
