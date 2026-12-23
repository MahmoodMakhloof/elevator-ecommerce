/**
 * «3 عروض جديدة» on the technician's and the company's Home: what waits for my answer, as one
 * white card of rows (photo, name, how many offers and from what price) with the button that
 * opens them; only the first is filled. Mostly my price requests, and whatever else I asked for:
 * another technician's or company's offers, a transfer, a contract (`entryOfView`). The title
 * counts what arrived in the last 24 h (role summary, API v2) and says «يحتاج ردك» when none is
 * that new. A company's request with several lines adds how many of them are priced.
 * Nothing to answer: the latest open request, still waiting; no open request at all: nothing.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import {
  Button,
  Icon,
  SkeletonBox,
  Text,
  assetUrl,
  elevation,
  formatMoney,
  inReadingOrder,
  joinList,
  useI18n,
  useMarketCopy,
  useTheme,
  type CompanyProjectRequest,
  type IconName,
  type Money,
  type PartRequestSummary,
} from '@montra/core';
import { InlineMoney } from '../../components/InlineMoney';
import { Thumb } from '../../components/Thumb';
import type { ActivityAsk, ActivityView } from '../orders/describe';
import { AskLine } from './HomeActivity';
import { SectionTitle } from './HomeParts';
import type { MotionEntry } from './motion';

export interface OfferEntry {
  id: string;
  title: string;
  photo: string | null;
  offers: number;
  /** Of them, received in the last 24 h. */
  fresh: number;
  best: { amount: Money; currency: string; decimals?: number | null } | null;
  lines?: { priced: number; total: number; percent: number };
  href: Href;
  icon?: IconName;
  /** Another kind than a price request: what waits and for what, in the words of «طلباتي». */
  other?: { ask: ActivityAsk; kind: string };
}

const requestHref = (id: string): Href => ({ pathname: '/request/[id]', params: { id } });

export const entryOfRequest = (r: PartRequestSummary, fresh = 0): OfferEntry => ({
  id: r.id,
  title: r.title,
  photo: assetUrl(r.images?.[0]),
  offers: r.offersCount,
  fresh,
  best: r.bestPrice === null || r.bestPrice === undefined ? null : { amount: r.bestPrice, currency: r.country.currency, decimals: r.country.currencyDecimals },
  href: requestHref(r.id),
});

export const entryOfView = (key: string, view: ActivityView): OfferEntry => ({
  id: key,
  title: view.title,
  photo: view.photo,
  offers: view.ask?.offers ?? 0,
  fresh: 0,
  best: null,
  href: view.href,
  icon: view.icon,
  other: view.ask ? { ask: view.ask, kind: view.kind } : undefined,
});

/** Every entry that waits, in the order of `motion.reply`. */
export const entriesOf = (reply: MotionEntry[], newOffers: Record<string, number>): OfferEntry[] =>
  reply.map((e) => (e.kind === 'request' ? entryOfRequest(e.item, newOffers[e.item.id]) : entryOfView(e.key, e.view)));

export const entryOfProject = (p: CompanyProjectRequest): OfferEntry => {
  // The best offer's own coverage when the API sends it.
  const priced = p.bestCoverage ?? { pricedLines: p.pricedLines, lineCount: p.lineCount };
  return {
    id: p.id,
    title: p.title,
    photo: null,
    offers: p.offersCount,
    fresh: p.newOffersCount,
    // Null even with offers when none prices the whole request yet.
    best: p.bestTotal === null || p.bestTotal === undefined ? null : { amount: p.bestTotal, currency: p.bestTotalCurrency ?? p.currency },
    lines: { priced: priced.pricedLines, total: priced.lineCount, percent: Math.max(0, Math.min(100, p.progressPct)) },
    href: requestHref(p.id),
    icon: 'layers-outline',
  };
};

export function HomeOffers({ loading, entries, waiting, max = 3 }: { loading: boolean; entries: OfferEntry[]; waiting?: MotionEntry; max?: number }) {
  const { t } = useI18n();
  const theme = useTheme();
  const card = [{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)];
  if (loading) {
    return (
      <View style={styles.gap}>
        <SectionTitle title={t('roleHome.needsReply')} />
        <SkeletonBox height={144} />
      </View>
    );
  }
  if (!entries.length && !waiting) return null;
  const fresh = entries.reduce((n, e) => n + e.fresh, 0);
  return (
    <View style={styles.gap}>
      <SectionTitle
        title={!entries.length ? t('roleHome.waitingTitle') : fresh ? t('roleHome.newOffersBadge', { count: fresh }) : t('roleHome.needsReply')}
        action={{ label: t('roleHome.all'), onPress: () => router.navigate('/(tabs)/requests') }}
      />
      <View style={card}>
        {entries.length ? entries.slice(0, max).map((e, i) => <OfferRow key={e.id} entry={e} first={i === 0} />) : waiting ? <WaitingRow entry={waiting} /> : null}
      </View>
    </View>
  );
}

function OfferRow({ entry, first }: { entry: OfferEntry; first: boolean }) {
  const { t, locale } = useI18n();
  const c = useTheme().colors;
  const other = entry.other;
  const count = other ? other.ask.title : entry.fresh ? t('roleHome.newOffersBadge', { count: entry.fresh }) : t('roleHome.offersBadge', { count: entry.offers });
  const best = entry.best ? formatMoney(entry.best.amount, entry.best.currency, entry.best.decimals, locale) : null;
  const many = entry.offers > 1;
  const lines = entry.lines ? t('roleHome.company.priced', { priced: entry.lines.priced, total: entry.lines.total }) : null;
  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Pressable
        onPress={() => router.push(entry.href)}
        accessibilityRole="button"
        accessibilityLabel={joinList([entry.title, count, best, lines], locale)}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Thumb uri={entry.photo} size={48} icon={entry.icon ?? 'pricetag-outline'} />
        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
            {inReadingOrder(entry.title, locale)}
          </Text>
          {other ? (
            <AskLine ask={other.ask} kind={other.kind} size={13} />
          ) : (
            <Text variant="small" tabular numberOfLines={2} style={styles.detail}>
              {entry.best ? (
                <>
                  {t(many ? 'roleHome.offersStart' : 'roleHome.customer.offerAt', { offers: count })}{' '}
                  <InlineMoney amount={entry.best.amount} currency={entry.best.currency} decimals={entry.best.decimals} size={13} />
                </>
              ) : (
                count
              )}
            </Text>
          )}
          {entry.lines ? (
            <View style={styles.lines}>
              <View style={[styles.track, { backgroundColor: c.divider }]}>
                <View style={[styles.fill, { backgroundColor: c.action, width: `${entry.lines.percent}%` }]} />
              </View>
              <Text variant="small" tabular style={styles.linesText}>
                {lines}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <Button
        label={other ? other.ask.short : t(many ? 'roleHome.compareShort' : 'roleHome.reviewShort')}
        accessibilityLabel={`${other ? other.ask.action : t(many ? 'roleHome.compare' : 'roleHome.customer.viewOffer')}: ${entry.title}`}
        variant={first ? 'primary' : 'outline'}
        size="sm"
        onPress={() => router.push(entry.href)}
        style={styles.button}
      />
    </View>
  );
}

function WaitingRow({ entry }: { entry: MotionEntry }) {
  const { locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = useTheme().colors;
  const request = entry.kind === 'request' ? entry.item : null;
  const view = entry.kind === 'other' ? entry.view : null;
  const title = view ? view.title : inReadingOrder(request!.title, locale);
  const status = view ? view.status : mt('roleHome.customer.waiting');
  return (
    <Pressable
      onPress={() => router.push(view ? view.href : requestHref(request!.id))}
      accessibilityRole="button"
      accessibilityLabel={joinList([title, status], locale)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Thumb uri={view ? view.photo : assetUrl(request!.images?.[0])} size={48} icon={view ? view.icon : 'time-outline'} />
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
          {title}
        </Text>
        <Text variant="small" numberOfLines={1} style={styles.detail}>
          {status}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 72 },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, minWidth: 0 },
  name: { fontWeight: '700' },
  detail: { fontSize: 13 },
  lines: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  track: { flex: 1, maxWidth: 72, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%' },
  linesText: { fontSize: 12 },
  button: { minHeight: 44, minWidth: 64, borderRadius: 12 },
  pressed: { opacity: 0.7 },
});
