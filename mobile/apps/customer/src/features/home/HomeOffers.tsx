/**
 * «3 عروض جديدة» on the technician's and the company's Home: my requests that have offers, as
 * one white card of rows (photo, name, how many offers and from what price) with the button
 * that opens them; only the first is filled. The title counts what arrived in the last 24 h
 * (role summary, API v2) and says «يحتاج ردك» when none is that new.
 * A company's request with several lines adds how many of them are priced.
 * Nothing to answer: the latest open request, still waiting; no open request at all: nothing.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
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
  type Money,
  type PartRequestSummary,
} from '@montra/core';
import { InlineMoney } from '../../components/InlineMoney';
import { Thumb } from '../../components/Thumb';
import { SectionTitle } from './HomeParts';

export interface OfferEntry {
  id: string;
  title: string;
  photo: string | null;
  offers: number;
  /** Of them, received in the last 24 h. */
  fresh: number;
  best: { amount: Money; currency: string; decimals?: number | null } | null;
  lines?: { priced: number; total: number; percent: number };
}

export const entryOfRequest = (r: PartRequestSummary, fresh = 0): OfferEntry => ({
  id: r.id,
  title: r.title,
  photo: assetUrl(r.images?.[0]),
  offers: r.offersCount,
  fresh,
  best: r.bestPrice === null || r.bestPrice === undefined ? null : { amount: r.bestPrice, currency: r.country.currency, decimals: r.country.currencyDecimals },
});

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
  };
};

const open = (id: string) => router.push({ pathname: '/request/[id]', params: { id } });

export function HomeOffers({ loading, entries, waiting, max = 3 }: { loading: boolean; entries: OfferEntry[]; waiting?: PartRequestSummary; max?: number }) {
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
        {entries.length ? entries.slice(0, max).map((e, i) => <OfferRow key={e.id} entry={e} first={i === 0} />) : waiting ? <WaitingRow item={waiting} /> : null}
      </View>
    </View>
  );
}

function OfferRow({ entry, first }: { entry: OfferEntry; first: boolean }) {
  const { t, locale } = useI18n();
  const c = useTheme().colors;
  const count = entry.fresh ? t('roleHome.newOffersBadge', { count: entry.fresh }) : t('roleHome.offersBadge', { count: entry.offers });
  const best = entry.best ? formatMoney(entry.best.amount, entry.best.currency, entry.best.decimals, locale) : null;
  const many = entry.offers > 1;
  const lines = entry.lines ? t('roleHome.company.priced', { priced: entry.lines.priced, total: entry.lines.total }) : null;
  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Pressable
        onPress={() => open(entry.id)}
        accessibilityRole="button"
        accessibilityLabel={joinList([entry.title, count, best, lines], locale)}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Thumb uri={entry.photo} size={48} icon={entry.lines ? 'layers-outline' : 'pricetag-outline'} />
        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
            {inReadingOrder(entry.title, locale)}
          </Text>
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
        label={t(many ? 'roleHome.compareShort' : 'roleHome.reviewShort')}
        accessibilityLabel={`${t(many ? 'roleHome.compare' : 'roleHome.customer.viewOffer')}: ${entry.title}`}
        variant={first ? 'primary' : 'outline'}
        size="sm"
        onPress={() => open(entry.id)}
        style={styles.button}
      />
    </View>
  );
}

function WaitingRow({ item }: { item: PartRequestSummary }) {
  const { locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = useTheme().colors;
  const status = mt('roleHome.customer.waiting');
  return (
    <Pressable
      onPress={() => open(item.id)}
      accessibilityRole="button"
      accessibilityLabel={joinList([item.title, status], locale)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Thumb uri={assetUrl(item.images?.[0])} size={48} icon="time-outline" />
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
          {inReadingOrder(item.title, locale)}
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
