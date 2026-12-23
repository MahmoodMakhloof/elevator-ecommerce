/**
 * S-Company — the company's Home. RoleHero (name, «موثّقة», one field with «المساعد» beside
 * it, four shortcuts: multi-item request, new tender, specs to items, store), then what
 * moves money first: the offers on its requests (HomeOffers; a project request shows how many
 * of its items are priced), «شغل قريب منك» for a company with a provider profile, and the
 * project requests still waiting. Then a tender tile (the one ink surface) and the
 * maintenance-contracts tile, the catalogue (categories, featured, brands) and the platform
 * tools once (HomeFeatures without tenders: the tile above is the tender entry).
 * Project requests and the open tender come from GET /home/company (API v2 §5) when present,
 * else from the lists the app already loads. «نشاط الفريق» is not shown: the API has no team
 * model yet (team: null).
 */

import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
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
import { HomeOffers, entryOfProject, entryOfRequest } from './HomeOffers';
import { NearbyJobs } from './NearbyJobs';
import { AnswersBanner, DraftBanner, VerifyBanner } from './HomeBanners';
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
  const contracts = useApi((signal) => contractsApi.providerContracts({ status: 'ACTIVE' }, signal), [user?.id], { enabled: home.signedIn && provider });

  const name = user?.proCompanyName || user?.name || t('onboarding.roles.COMPANY.title');
  const liveTenders = (tenders.data?.items ?? []).filter((x) => LIVE_TENDER.has(x.status));
  const openTender = fromSummary ? summary.openTender : liveTenders.find((x) => x.status === 'OPEN') ?? liveTenders[0] ?? null;
  const loading = home.company.loading || home.requests.loading;
  // One request, one row: what has offers is above, the project requests still waiting under it.
  const projects = summary?.projectRequests ?? [];
  const isProject = new Set(projects.map((p) => p.id));
  const offers = [
    ...projects.filter((p) => p.offersCount > 0).map(entryOfProject),
    ...home.needsReply.filter((r) => !isProject.has(r.id)).map((r) => entryOfRequest(r, home.newOffers[r.id])),
  ].sort((a, b) => b.fresh - a.fresh);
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
            onRefresh={() => void Promise.all([home.refresh(), fromSummary ? undefined : tenders.refresh(), provider ? contracts.refresh() : undefined])}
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
            {home.verified ? <Badge label={t('roleHome.company.verified')} tone="onInk" size="sm" /> : null}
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
        {home.signedIn ? <HomeOffers loading={loading} entries={offers} /> : null}
        {home.signedIn && provider ? <NearbyJobs tech={home.tech} hideEmpty /> : null}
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

        <View style={styles.tiles}>
          <Pressable
            onPress={() => (openTender ? router.push({ pathname: '/tender/[id]', params: { id: openTender.id } }) : router.push('/tender/new'))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tile, { backgroundColor: c.ink, borderRadius: theme.radius.lg, opacity: pressed ? 0.9 : 1 }]}
          >
            <Text variant="small" style={{ color: c.onInkMuted }}>
              {openTender ? t('roleHome.company.openTender') : t('roleHome.company.tenders')}
            </Text>
            <Text variant="label" numberOfLines={2} style={[styles.tileTitle, { color: c.onInk }]}>
              {openTender ? openTender.title : t('roleHome.company.newTender')}
            </Text>
            <Text variant="small" style={{ color: c.onInk }} numberOfLines={1}>
              {openTender ? t('roleHome.company.closes', { when: relativeTime(openTender.deadline, t) }) : t('roleHome.company.newTenderHint')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.push(provider ? '/provider/contracts' : '/provider')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
          >
            <Text variant="small" tone="muted">
              {t('roleHome.company.contracts')}
            </Text>
            <Text variant="label" numberOfLines={2} style={styles.tileTitle} tabular>
              {provider
                  ? t('roleHome.company.activeContracts', { count: contracts.data?.total ?? 0 })
                  : t('roleHome.company.setupProvider')}
            </Text>
            <Text variant="small" tone="link" numberOfLines={1}>
              {provider ? t('roleHome.company.openContracts') : t('roleHome.company.setupProviderHint')}
            </Text>
          </Pressable>
        </View>

        {!home.verified && !home.pending ? <VerifyBanner /> : null}
        {/* Under the hero's content, as on the web (owner, 2026-12-19). */}
        <AnswersBanner />
        <HomeDiscover inset={16} />
        <HomeFeatures exclude={['tenders']} inset={16} />
      </View>
    </ScrollView>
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
  tile: { flex: 1, padding: 16, gap: 8, minHeight: 120 },
  tileTitle: { fontSize: 15, lineHeight: 21 },
});
