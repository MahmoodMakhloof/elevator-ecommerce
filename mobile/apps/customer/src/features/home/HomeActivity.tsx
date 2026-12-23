/**
 * What is in motion on the customer Home, as white cards of rows (the sideways strip hid
 * everything after the first two):
 *   NeedsReplyCard   «يحتاج ردك»: open requests with offers, whoever sent them (traders, a
 *                    technician, a company), a transfer to make, a contract to accept. The first
 *                    one is open, with its photo, best price, stage line and the screen's one
 *                    primary button; the others are compact rows. Above the needs.
 *   RunningCard      «طلباتك الجارية»: what is open with nothing to do now. Above the needs when
 *                    nothing waits for a reply, under them otherwise.
 *
 * Data: useRoleHome (`motion`), the words of the other kinds from «طلباتي» (orders/describe.ts).
 * States: a skeleton on the first load; nothing at all when nothing is open; a one-line
 * error with retry only when every list failed.
 */

import type { ReactNode } from 'react';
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
  type PartRequestSummary,
} from '@montra/core';
import { InlineMoney } from '../../components/InlineMoney';
import { Thumb } from '../../components/Thumb';
import { summaryFloor } from '../market/stage';
import { StageLine } from '../market/StageLine';
import type { ActivityAsk, ActivityView } from '../orders/describe';
import { SectionTitle } from './HomeParts';
import type { MotionEntry } from './motion';
import type { RoleHome } from './useRoleHome';

/** Rows per card; «كل طلباتي» has the rest. */
const MAX = 3;

/** First load: nothing waits yet, and a list that could say so is still on its way. */
export const motionLoading = (home: RoleHome) =>
  home.signedIn && !home.motion.reply.length && ((home.requests.loading && !home.requests.data) || (home.others.loading && !home.others.data));

const openRequests = () => router.navigate('/(tabs)/requests');
const openRequest = (id: string) => router.push({ pathname: '/request/[id]', params: { id } });

/** The card above the needs: what waits for a reply, else what is running, else its loading / error line. */
export function HomeActivityTop({ home }: { home: RoleHome }) {
  const { t } = useI18n();
  const theme = useTheme();
  const { reply, running } = home.motion;
  if (motionLoading(home)) {
    return (
      <View style={styles.gap} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
        <SectionTitle title={t('roleHome.customer.activity.title')} />
        <SkeletonBox height={140} />
      </View>
    );
  }
  if (home.signedIn && !reply.length && !running.length && home.requests.error && home.others.error) {
    return (
      <Pressable
        onPress={() => void Promise.all([home.requests.reload(), home.others.reload()])}
        accessibilityRole="button"
        accessibilityLabel={`${t('roleHome.customer.activity.failed')} ${t('roleHome.customer.activity.retry')}`}
        style={styles.error}
      >
        <Icon name="refresh-outline" size={20} color={theme.colors.actionText} />
        <Text variant="small" tone="muted" style={styles.flex}>
          {t('roleHome.customer.activity.failed')}
        </Text>
        <Text variant="label" tone="link">
          {t('roleHome.customer.activity.retry')}
        </Text>
      </Pressable>
    );
  }
  if (!reply.length) return <RunningCard entries={running} all />;

  const [first, ...rest] = reply.slice(0, MAX);
  return (
    <View style={styles.gap}>
      <SectionTitle title={t('roleHome.needsReply')} action={{ label: t('roleHome.customer.allRequests'), onPress: openRequests }} />
      <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {first!.kind === 'request' ? <Lead item={first!.item} newOffers={home.newOffers[first!.item.id]} /> : <OtherLead view={first!.view} />}
        {rest.map((e) => (
          <EntryRow key={e.key} entry={e} newOffers={home.newOffers} divided />
        ))}
      </View>
    </View>
  );
}

/** «طلباتك الجارية»; `all` adds the «كل طلباتي» link when no card above has it. */
export function RunningCard({ entries, all = false }: { entries: MotionEntry[]; all?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const rows = entries.slice(0, MAX);
  if (!rows.length) return null;
  return (
    <View style={styles.gap}>
      <SectionTitle title={t('roleHome.customer.activity.title')} action={all ? { label: t('roleHome.customer.allRequests'), onPress: openRequests } : undefined} />
      <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {rows.map((e, i) => (
          <EntryRow key={e.key} entry={e} divided={i > 0} />
        ))}
      </View>
    </View>
  );
}

function EntryRow({ entry, newOffers, divided }: { entry: MotionEntry; newOffers?: Record<string, number>; divided: boolean }) {
  return entry.kind === 'request' ? (
    <RequestRow item={entry.item} newOffers={newOffers?.[entry.item.id]} divided={divided} />
  ) : (
    <OtherRow view={entry.view} divided={divided} />
  );
}

/** «3 عروض» / «عرضان جديدان», and the best price in words for screen readers. */
function useOffers(item: PartRequestSummary, newOffers?: number) {
  const { t, locale } = useI18n();
  const offers = newOffers ? t('roleHome.newOffersBadge', { count: newOffers }) : t('roleHome.offersBadge', { count: item.offersCount });
  const best = item.bestPrice === null || item.bestPrice === undefined ? null : formatMoney(item.bestPrice, item.country.currency, item.country.currencyDecimals, locale);
  return { offers, best };
}

function OffersLine({ item, newOffers, size }: { item: PartRequestSummary; newOffers?: number; size: number }) {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const { offers, best } = useOffers(item, newOffers);
  const text = { fontSize: size };
  if (!item.offersCount) {
    return (
      <Text variant="small" numberOfLines={1} style={text}>
        {mt('roleHome.customer.waiting')}
      </Text>
    );
  }
  return (
    <Text variant="small" tabular numberOfLines={2} style={text}>
      {best === null ? (
        offers
      ) : (
        <>
          {t(item.offersCount > 1 ? 'roleHome.customer.offersFrom' : 'roleHome.customer.offerAt', { offers })}{' '}
          <InlineMoney amount={item.bestPrice} currency={item.country.currency} decimals={item.country.currencyDecimals} size={size} />
        </>
      )}
    </Text>
  );
}

/** What another kind waits for, in one line: «طلب فني · عرضان», «طلب شراء · بانتظار التحويل: 4,150 ج.م». */
export function AskLine({ ask, kind, size }: { ask: ActivityAsk; kind: string; size: number }) {
  return (
    <Text variant="small" tabular numberOfLines={2} style={{ fontSize: size }}>
      {/* «عرض عقد صيانة» already names its type. */}
      {ask.title.includes(kind) ? ask.title : `${kind} · ${ask.title}`}
      {ask.price ? (
        <>
          {ask.price.label ? `: ${ask.price.label} ` : ': '}
          <InlineMoney amount={ask.price.amount} currency={ask.price.currency} decimals={ask.price.decimals} size={size} />
          {ask.price.after ? ` ${ask.price.after}` : ''}
        </>
      ) : null}
    </Text>
  );
}

/** The first request that waits for a reply, with the screen's one primary button. */
function Lead({ item, newOffers }: { item: PartRequestSummary; newOffers?: number }) {
  const { t, locale } = useI18n();
  const { offers, best } = useOffers(item, newOffers);
  return (
    <View style={styles.lead}>
      <Pressable
        onPress={() => openRequest(item.id)}
        accessibilityRole="button"
        accessibilityLabel={joinList([item.title, offers, best], locale)}
        style={({ pressed }) => [styles.leadTop, pressed && styles.pressed]}
      >
        <Thumb uri={assetUrl(item.images?.[0])} size={56} />
        <View style={styles.flex}>
          <Text variant="subheading" numberOfLines={1}>
            {inReadingOrder(item.title, locale)}
          </Text>
          <OffersLine item={item} newOffers={newOffers} size={14} />
        </View>
      </Pressable>
      <View style={styles.leadFoot}>
        <StageLine current={summaryFloor(item)} style={styles.flex} />
        <Button label={t(item.offersCount > 1 ? 'roleHome.compare' : 'roleHome.customer.viewOffer')} onPress={() => openRequest(item.id)} />
      </View>
    </View>
  );
}

/** The same place for another kind; its place and age stand where the stage line does. */
function OtherLead({ view }: { view: ActivityView }) {
  const { locale } = useI18n();
  const ask = view.ask!;
  const open = () => router.push(view.href);
  return (
    <View style={styles.lead}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={joinList([view.title, view.kind, ask.title], locale)}
        style={({ pressed }) => [styles.leadTop, pressed && styles.pressed]}
      >
        <Thumb uri={view.photo} size={56} icon={view.icon} />
        <View style={styles.flex}>
          <Text variant="subheading" numberOfLines={1}>
            {view.title}
          </Text>
          <AskLine ask={ask} kind={view.kind} size={14} />
        </View>
      </Pressable>
      <View style={styles.leadFoot}>
        <Text variant="small" numberOfLines={2} style={[styles.flex, styles.detail]}>
          {view.meta}
        </Text>
        <Button label={ask.action} onPress={open} />
      </View>
    </View>
  );
}

function RequestRow({ item, newOffers, divided }: { item: PartRequestSummary; newOffers?: number; divided: boolean }) {
  const { locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const { offers, best } = useOffers(item, newOffers);
  return (
    <Row
      divided={divided}
      onPress={() => openRequest(item.id)}
      label={joinList([item.title, item.offersCount ? offers : mt('roleHome.customer.waiting'), best], locale)}
      thumb={<Thumb uri={assetUrl(item.images?.[0])} size={44} />}
      title={inReadingOrder(item.title, locale)}
    >
      <OffersLine item={item} newOffers={newOffers} size={13} />
    </Row>
  );
}

function OtherRow({ view, divided }: { view: ActivityView; divided: boolean }) {
  const { locale } = useI18n();
  return (
    <Row
      divided={divided}
      onPress={() => router.push(view.href)}
      label={joinList([view.title, view.ask ? view.ask.title : view.status], locale)}
      thumb={<Thumb uri={view.photo} size={44} icon={view.icon} />}
      title={view.title}
    >
      {view.ask ? (
        <AskLine ask={view.ask} kind={view.kind} size={13} />
      ) : (
        <Text variant="small" tabular numberOfLines={1} style={styles.detail}>
          {view.status}
        </Text>
      )}
    </Row>
  );
}

function Row({ divided, onPress, label, thumb, title, children }: { divided: boolean; onPress: () => void; label: string; thumb: ReactNode; title: string; children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, divided && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
    >
      {thumb}
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1} style={styles.rowTitle}>
          {title}
        </Text>
        {children}
      </View>
      <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 12 },
  lead: { padding: 16, gap: 14 },
  leadTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  leadFoot: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 68 },
  rowTitle: { fontWeight: '700' },
  pressed: { opacity: 0.7 },
  detail: { fontSize: 13 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
});
