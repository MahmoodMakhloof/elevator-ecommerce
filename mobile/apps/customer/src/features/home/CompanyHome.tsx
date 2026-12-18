/**
 * S-Company — the company's Home: organised. White header (company initial on
 * ink, name, «موثّقة»), three numbers (open requests · offers · tenders), the
 * project requests with their stage bar, then a tender tile (the one ink
 * surface) and the maintenance-contracts tile, the catalogue (categories, featured,
 * brands), then the platform tools once (HomeFeatures without tenders: the tile above is
 * the tender entry). «تركيب وصيانة» and the eight-tile index are gone: the technicians
 * card in HomeFeatures is the one way to ask for technician offers.
 * Numbers, project rows (priced-lines progress) and the open tender come from
 * GET /home/company (API v2 §5) when present, else from the lists the app
 * already loads. «نشاط الفريق» is not shown: the API has no team model yet (team: null).
 */

import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Badge,
  Rise,
  SkeletonBox,
  Text,
  contractsApi,
  elevation,
  formatMoney,
  isServiceProvider,
  marketFloors,
  relativeTime,
  tendersApi,
  useApi,
  useI18n,
  useSession,
  useTheme,
  type CompanyProjectRequest,
  type PartRequestSummary,
} from '@montra/core';
import { summaryFloor } from '../market/stage';
import { BellButton, SectionTitle } from './HomeParts';
import { AnswersBanner, DraftBanner, VerifyBanner } from './HomeBanners';
import { HomeDiscover } from './HomeDiscover';
import { HomeFeatures } from './HomeFeatures';
import { SearchLauncher } from '../store/components/SearchBar';
import type { RoleHome } from './useRoleHome';

const LIVE_TENDER = new Set(['OPEN', 'PENDING_PAYMENT', 'CLOSED']);

export function CompanyHome({ home, hasDraft }: { home: RoleHome; hasDraft: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const user = useSession((s) => s.user);
  const provider = isServiceProvider(user);
  const summary = home.company.data;
  const fromSummary = summary !== undefined && summary !== null;
  const tenders = useApi(() => tendersApi.mine(1), [user?.id], { enabled: home.signedIn && !home.company.loading && !fromSummary });
  const contracts = useApi((signal) => contractsApi.providerContracts({ status: 'ACTIVE' }, signal), [user?.id], { enabled: home.signedIn && provider });

  const name = user?.proCompanyName || user?.name || t('onboarding.roles.COMPANY.title');
  const k = summary?.kpis;
  const liveTenders = (tenders.data?.items ?? []).filter((x) => LIVE_TENDER.has(x.status));
  const openTender = fromSummary ? summary.openTender : liveTenders.find((x) => x.status === 'OPEN') ?? liveTenders[0] ?? null;
  const derivedOffers = home.open.reduce((n, r) => n + r.offersCount, 0);
  const summaryLoading = home.company.loading;
  const kpis = [
    { n: k?.openRequests ?? home.open.length, label: t('roleHome.company.kpiOpen'), loading: summaryLoading || (!k && home.requests.loading) },
    k && k.newOffers > 0
      ? { n: k.newOffers, label: t('roleHome.company.kpiNewOffers'), loading: false }
      : { n: k?.offers ?? derivedOffers, label: t('roleHome.company.kpiOffers'), loading: summaryLoading || (!k && home.requests.loading) },
    { n: k?.openTenders ?? liveTenders.length, label: t('roleHome.company.kpiTenders'), loading: summaryLoading || (!k && tenders.loading) },
  ];
  const sub = t('roleHome.company.kind');
  // Project rows: the server's multi-line requests (priced-lines progress); else my open requests on the floors.
  const projects = summary?.projectRequests ?? [];
  const rows = (home.requests.data?.items ?? []).filter((r) => r.status === 'OPEN' || r.offersCount > 0).slice(0, 3);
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
      <View style={[styles.header, { backgroundColor: c.card, paddingTop: insets.top + 16, borderBottomColor: c.border }]}>
        <View style={styles.headRow}>
          <View style={[styles.mark, { backgroundColor: c.ink, borderRadius: theme.radius.md }]}>
            <Text style={[styles.markText, { color: c.onInk }]}>{name.trim().charAt(0)}</Text>
          </View>
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.name} accessibilityRole="header">
              {name}
            </Text>
            <Text variant="small" tone="muted" numberOfLines={1} tabular>
              {sub}
            </Text>
          </View>
          {home.verified ? <Badge label={t('roleHome.company.verified')} tone="verified" /> : null}
          <BellButton />
        </View>
        <View style={styles.kpis}>
          {kpis.map((k, i) => (
            <Rise key={k.label} index={i} style={[styles.kpi, { backgroundColor: c.background, borderRadius: theme.radius.md }]}>
              <View accessible accessibilityLabel={`${k.n} ${k.label}`}>
                {k.loading ? <SkeletonBox width={32} height={24} /> : <Text tabular style={[styles.kpiN, { color: c.text }]}>{String(k.n)}</Text>}
                <Text variant="small" tone="muted" numberOfLines={1}>
                  {k.label}
                </Text>
              </View>
            </Rise>
          ))}
        </View>
      </View>

      <View style={styles.body}>
        <SearchLauncher onPress={() => router.push('/shop/search')} />
        <AnswersBanner />
        {hasDraft ? <DraftBanner /> : null}
        <View style={styles.gap}>
          <SectionTitle
            title={t('roleHome.company.projects')}
            action={{ label: t('roleHome.company.newMulti'), onPress: () => router.push('/request/new') }}
          />
          {summaryLoading || (!fromSummary && home.requests.loading) ? (
            <SkeletonBox height={168} />
          ) : (fromSummary ? projects.length : rows.length) === 0 ? (
            <Text variant="small" tone="muted">
              {t('roleHome.company.noProjects')}
            </Text>
          ) : (
            <View style={[styles.list, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
              {fromSummary
                ? projects.map((p, i) => <ServerProjectRow key={p.id} item={p} first={i === 0} />)
                : rows.map((r, i) => <ProjectRow key={r.id} item={r} first={i === 0} />)}
            </View>
          )}
        </View>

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
        <HomeDiscover inset={16} />
        <HomeFeatures exclude={['tenders']} inset={16} />
      </View>
    </ScrollView>
  );
}

/** A multi-line request from GET /home/company: «N بنود», offers badge, priced-lines bar. */
function ServerProjectRow({ item, first }: { item: CompanyProjectRequest; first: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  // bestTotal may be null even with offers (none prices the request yet): then no line.
  const bestNum = item.bestTotal === null || item.bestTotal === undefined ? NaN : Number(item.bestTotal);
  const best = Number.isFinite(bestNum)
    ? t('roleHome.company.best', { price: formatMoney(bestNum, item.bestTotalCurrency ?? item.currency, null, locale) })
    : null;
  const badge = item.newOffersCount > 0 ? t('roleHome.newOffersBadge', { count: item.newOffersCount }) : item.offersCount > 0 ? t('roleHome.offersBadge', { count: item.offersCount }) : t('roleHome.waitingShort');
  // Prefer the best offer's own coverage when the API sends it.
  const priced = item.bestCoverage ?? { pricedLines: item.pricedLines, lineCount: item.lineCount };
  const meta = t('roleHome.company.priced', { priced: priced.pricedLines, total: priced.lineCount });
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.id } })}
      accessibilityRole="button"
      accessibilityLabel={[item.title, badge, meta, best].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && { backgroundColor: c.background }]}
    >
      <View style={styles.rowTop}>
        <Text variant="label" numberOfLines={1} style={styles.flex}>
          {item.title}
        </Text>
        <Badge label={badge} tone={item.offersCount > 0 ? 'verified' : 'neutral'} />
      </View>
      <View style={styles.progressRow}>
        <View style={[styles.track, { backgroundColor: c.divider }]}>
          <View style={[styles.fill, { backgroundColor: c.action, width: `${Math.max(0, Math.min(100, item.progressPct))}%` }]} />
        </View>
        <Text variant="small" tone="muted" tabular>
          {meta}
        </Text>
      </View>
      {best ? (
        <Text variant="small" tabular style={{ color: c.text, fontWeight: '600' }}>
          {best}
        </Text>
      ) : null}
    </Pressable>
  );
}

function ProjectRow({ item, first }: { item: PartRequestSummary; first: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const floor = summaryFloor(item);
  const floors = marketFloors(t);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${floors[floor]}`}
      style={({ pressed }) => [styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && { backgroundColor: c.background }]}
    >
      <View style={styles.rowTop}>
        <Text variant="label" numberOfLines={1} style={styles.flex}>
          {item.title}
        </Text>
        <Badge
          label={item.offersCount > 0 ? t('roleHome.offersBadge', { count: item.offersCount }) : t('roleHome.waitingShort')}
          tone={item.offersCount > 0 ? 'verified' : 'neutral'}
        />
      </View>
      <View style={styles.progressRow}>
        <View style={[styles.track, { backgroundColor: c.divider }]}>
          <View style={[styles.fill, { backgroundColor: c.action, width: `${((floor + 1) / floors.length) * 100}%` }]} />
        </View>
        <Text variant="small" tone="muted">
          {floors[floor]}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 88 },
  header: { paddingHorizontal: 16, paddingBottom: 16, gap: 16, borderBottomWidth: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  markText: { fontSize: 16, fontWeight: '600' },
  name: { fontSize: 16 },
  kpis: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, padding: 12 },
  kpiN: { fontSize: 20, fontWeight: '700', lineHeight: 28 },
  body: { padding: 16, gap: 24 },
  gap: { gap: 12 },
  list: {},
  row: { paddingVertical: 12, paddingHorizontal: 16, gap: 8, minHeight: 64 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%' },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, padding: 16, gap: 8, minHeight: 120 },
  tileTitle: { fontSize: 15, lineHeight: 21 },
});
