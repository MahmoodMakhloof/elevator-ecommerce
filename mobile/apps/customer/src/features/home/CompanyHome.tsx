/**
 * S-Company — the company's Home. RoleHero (name, «موثّقة», one field with «المساعد» beside
 * it, four shortcuts: multi-item request, new tender, specs to items, store), then what
 * moves money first: the offers on its requests (HomeOffers; a project request shows how many
 * of its items are priced), one VerifyCard while it is not verified, «شغل قريب منك» for a
 * company with a provider profile, and the project requests still waiting. Its own open tender
 * is the one ink surface. Verified and with a service profile, two tiles lead to the work only a
 * company gets: tenders to bid on and maintenance contracts (without the profile, the way to it).
 * Then the maintenance guide for its technicians (HomeGuide), the catalogue (categories, featured, brands) and the
 * other tools a company uses (HomeFeatures).
 * Project requests and the open tender come from GET /home/company (API v2 §5) when present,
 * else from the lists the app already loads. «نشاط الفريق» is not shown: the API has no team
 * model yet (team: null).
 */

import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  HomeGuide,
  Icon,
  Text,
  contractsApi,
  elevation,
  inReadingOrder,
  isServiceProvider,
  relativeTime,
  tendersApi,
  useApi,
  useI18n,
  useMarketCopy,
  useSession,
  useTheme,
} from '@montra/core';
import { Thumb } from '../../components/Thumb';
import { SectionTitle } from './HomeParts';
import { motionLoading } from './HomeActivity';
import { HomeOffers, entriesOf, entryOfProject } from './HomeOffers';
import { NearbyJobs } from './NearbyJobs';
import { VerifyCard } from '../account/VerifyCard';
import { homeGuide } from '../services/guideNav';
import { AnswersBanner, DraftBanner } from './HomeBanners';
import { HomeDiscover } from './HomeDiscover';
import { HomeFeatures } from './HomeFeatures';
import { RoleHero } from './RoleHero';
import type { RoleHome } from './useRoleHome';

const LIVE_TENDER = new Set(['OPEN', 'PENDING_PAYMENT', 'CLOSED']);

export function CompanyHome({ home, hasDraft }: { home: RoleHome; hasDraft: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  const provider = isServiceProvider(user);
  const summary = home.company.data;
  const fromSummary = summary !== undefined && summary !== null;
  const tenders = useApi(() => tendersApi.mine(1), [user?.id], { enabled: home.signedIn && !home.company.loading && !fromSummary });
  const verified = home.pro.state === 'verified';
  // Tenders and maintenance contracts are for verified companies, once their service profile exists.
  const working = verified && !!user?.serviceProviderId;
  const contracts = useApi((signal) => contractsApi.providerContracts({ status: 'ACTIVE' }, signal), [user?.id], { enabled: working });
  const bids = useApi(() => tendersApi.browse(), [user?.id], { enabled: working });

  const name = user?.proCompanyName || user?.name || t('onboarding.roles.COMPANY.title');
  const liveTenders = (tenders.data?.items ?? []).filter((x) => LIVE_TENDER.has(x.status));
  const openTender = fromSummary ? summary.openTender : liveTenders.find((x) => x.status === 'OPEN') ?? liveTenders[0] ?? null;
  const loading = home.company.loading || motionLoading(home);
  // One request, one row: what has offers is above, the project requests still waiting under it.
  const projects = summary?.projectRequests ?? [];
  const isProject = new Set(projects.map((p) => p.id));
  const offers = [
    ...projects.filter((p) => p.offersCount > 0).map(entryOfProject),
    ...entriesOf(
      home.motion.reply.filter((e) => e.kind === 'other' || !isProject.has(e.item.id)),
      home.newOffers,
    ),
  ].sort((a, b) => b.fresh - a.fresh);
  // A tender that waits for the choice is in the offers above.
  const tenderAbove = !!openTender && home.motion.reply.some((e) => e.key === `tender:${openTender.id}`);
  const waiting = fromSummary
    ? projects.filter((p) => !p.offersCount).map((p) => ({ id: p.id, title: p.title }))
    : home.open.filter((r) => !r.offersCount).slice(0, 3).map((r) => ({ id: r.id, title: r.title }));
  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        home.signedIn ? (
          <RefreshControl
            refreshing={home.requests.refreshing}
            onRefresh={() => void Promise.all([home.refresh(), fromSummary ? undefined : tenders.refresh(), ...(working ? [contracts.refresh(), bids.refresh()] : [])])}
            tintColor={c.action}
            colors={[c.action]}
          />
        ) : undefined
      }
    >
      <RoleHero
        title={name}
        badge={
          <>
            <Text variant="small" style={[styles.status, { color: c.onInkMuted }]} numberOfLines={1}>
              {t('roleHome.company.kind')}
            </Text>
            {verified ? <Badge label={t('roleHome.company.verified')} tone="onInk" size="sm" /> : null}
          </>
        }
        actions={[
          { href: '/request/new', label: t('roleHome.hero.multi'), icon: 'layers-outline' },
          { href: '/tender/new', label: t('roleHome.hero.tender'), icon: 'business-outline' },
          { href: '/project/tool', label: t('roleHome.hero.bom'), icon: 'list-outline' },
          { href: '/shop', label: t('roleHome.hero.store'), icon: 'storefront-outline' },
        ]}
        searchPlaceholder={t('roleHome.customer.search')}
      />

      <View style={styles.body}>
        {hasDraft ? <DraftBanner /> : null}
        <HomeOffers loading={loading} entries={offers} />
        <VerifyCard pro={home.pro} quiet={offers.length > 0} compact />
        {provider ? <NearbyJobs tech={home.tech} hideEmpty /> : null}
        {!loading && (waiting.length || !offers.length) ? (
          <View style={styles.gap}>
            <SectionTitle title={t('roleHome.company.projects')} action={{ label: t('roleHome.company.newMulti'), onPress: () => router.push('/request/new') }} />
            {waiting.length ? (
              <View style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
                {waiting.map((w, i) => (
                  <Pressable
                    key={w.id}
                    onPress={() => router.push({ pathname: '/request/[id]', params: { id: w.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${w.title}. ${mt('roleHome.customer.waiting')}`}
                    style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && { backgroundColor: c.background }]}
                  >
                    <Thumb uri={null} size={44} icon="time-outline" />
                    <View style={styles.flex}>
                      <Text variant="bodyStrong" numberOfLines={2} style={styles.rowTitle}>
                        {inReadingOrder(w.title, locale)}
                      </Text>
                      <Text variant="small" numberOfLines={1} style={styles.rowDetail}>
                        {mt('roleHome.customer.waiting')}
                      </Text>
                    </View>
                    <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text variant="small" tone="muted">
                {t('roleHome.company.noProjects')}
              </Text>
            )}
          </View>
        ) : null}

        {openTender && !tenderAbove ? (
          <Pressable
            onPress={() => router.push({ pathname: '/tender/[id]', params: { id: openTender.id } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tender, { backgroundColor: c.ink, borderRadius: theme.radius.lg, opacity: pressed ? 0.9 : 1 }]}
          >
            <View style={styles.flex}>
              <Text variant="small" style={{ color: c.onInkMuted }}>
                {t('roleHome.company.openTender')}
              </Text>
              <Text variant="label" numberOfLines={2} style={[styles.tileTitle, { color: c.onInk }]}>
                {openTender.title}
              </Text>
              <Text variant="small" style={{ color: c.onInk }} numberOfLines={1}>
                {t('roleHome.company.closes', { when: relativeTime(openTender.deadline, t) })}
              </Text>
            </View>
            <Icon name="chevron-forward" size={20} color={c.onInkMuted} flipRTL />
          </Pressable>
        ) : null}

        {working ? (
          <View style={styles.tiles}>
            <WorkTile
              label={t('roleHome.company.tenders')}
              title={bids.data ? t('roleHome.company.bids', { count: bids.data.total }) : t('roleHome.company.bidsAny')}
              link={t('roleHome.company.openBids')}
              onPress={() => router.push('/provider/tenders')}
            />
            <WorkTile
              label={t('roleHome.company.contracts')}
              title={t('roleHome.company.activeContracts', { count: contracts.data?.total ?? 0 })}
              link={t('roleHome.company.openContracts')}
              onPress={() => router.push('/provider/contracts')}
            />
          </View>
        ) : null}

        <HomeGuide reader="company" go={homeGuide} inset={16} />
        {/* Under the hero's content, as on the web (owner, 2026-12-19). */}
        <AnswersBanner />
        <HomeDiscover inset={16} />
        <HomeFeatures role="COMPANY" />
      </View>
    </ScrollView>
  );
}

/** One of the two doors to the work only a verified company gets. */
function WorkTile({ label, title, link, onPress }: { label: string; title: string; link: string; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${title}`}
      style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
    >
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <Text variant="label" numberOfLines={2} style={[styles.tileTitle, styles.grow]} tabular>
        {title}
      </Text>
      <Text variant="small" tone="link" numberOfLines={1}>
        {link}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 28 },
  status: { fontSize: 14, flexShrink: 1 },
  body: { padding: 16, paddingTop: 20, gap: 24 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 68 },
  rowTitle: { fontWeight: '700' },
  rowDetail: { fontSize: 13 },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, padding: 16, gap: 8, minHeight: 112 },
  // The two links sit on one line whatever the titles take.
  grow: { flexGrow: 1 },
  tender: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  tileTitle: { fontSize: 15, lineHeight: 21 },
});
