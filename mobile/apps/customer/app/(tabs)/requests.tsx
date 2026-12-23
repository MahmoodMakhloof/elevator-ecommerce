/**
 * OWNER: foundation — «طلباتي» tab (docs/UX_IA.md §1): everything the user asked for in one
 * list, in the order it needs them:
 *   «جارية»    «يحتاج ردك» first (offers to compare, a transfer to finish, a contract to
 *              accept), as cards with one button each, then «قيد المتابعة» as rows
 *   «منتهية»   delivered, closed, cancelled or expired
 * A picker beside the two narrows the list to one type, which ends with «عرض الكل» to that
 * type's full list screen. Merged client-side from the list endpoints of the dedicated screens
 * (src/features/orders/activity.ts); each entry's words come from ./describe.ts there, and it
 * opens the existing `[id]` screen.
 * The route stays `/requests` (app links map /market/requests here).
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Tabs, useFocusEffect, type Href } from 'expo-router';
import { Button, Card, EmptyState, ErrorState, ListItem, ListSkeleton, Screen, SegmentedTabs, Text, isServiceProvider, useI18n, useMarketCopy, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ActivityRows, ReplyCard } from '../../src/features/orders/ActivityList';
import { effectiveRole } from '../../src/features/onboarding/role';
import { TypePicker } from '../../src/features/orders/TypePicker';
import { ACTIVITY_FILTERS, useMyActivity, type ActivityFilterId, type ActivityKind } from '../../src/features/orders/activity';
import { describeActivity } from '../../src/features/orders/describe';

type Tab = 'running' | 'done';

/** Rows drawn at first and by each «عرض المزيد»: store orders come as one whole list. */
const STEP = 30;

export default function MyOrdersScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const user = useSession((st) => st.user);
  const [filterId, setFilterId] = useState<ActivityFilterId>('all');
  const [tab, setTab] = useState<Tab>('running');
  const [limit, setLimit] = useState(STEP);
  const filter = ACTIVITY_FILTERS.find((f) => f.id === filterId) ?? ACTIVITY_FILTERS[0];
  const kinds: readonly ActivityKind[] = filter.kinds;
  const activity = useMyActivity(kinds, signedIn);
  const focusedOnce = useRef(false);
  const refreshRef = useRef(activity.refresh);
  refreshRef.current = activity.refresh;
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  // Offers and status changes arrive while the user is elsewhere: refresh on return.
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current && signedInRef.current) void refreshRef.current();
      focusedOnce.current = true;
    }, []),
  );

  // While switching types the previous entries stay in `data`: show only this type's.
  const views = useMemo(
    () => (activity.data?.items ?? []).filter((i) => kinds.includes(i.kind)).map((i) => ({ key: i.key, view: describeActivity(i, { t, mt, locale }) })),
    [activity.data, kinds, t, mt, locale],
  );
  const reply = views.filter((v) => v.view.group === 'reply');
  const running = views.filter((v) => v.view.group === 'running');
  const done = views.filter((v) => v.view.group === 'done');
  const seeAll = 'seeAll' in filter ? filter.seeAll : null;

  const newRequest = () => router.push('/need');
  const pickTab = (next: Tab) => {
    setTab(next);
    setLimit(STEP);
  };
  const pickType = (next: ActivityFilterId) => {
    setFilterId(next);
    setLimit(STEP);
  };

  const headerAction = (
    <Tabs.Screen
      options={{
        headerRight: () => <Button label={t('nav.orders.new')} icon="add" variant="soft" size="sm" onPress={newRequest} style={styles.headerBtn} />,
      }}
    />
  );

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <SignInPrompt context="requests" secondaryAction={{ label: t('nav.signInPrompt.quote'), onPress: newRequest }} />
      </Screen>
    );
  }

  const loaded = !!activity.data && !(activity.fetching && views.length === 0);
  // Totals only when every entry is loaded, so a number is never short.
  const label = (id: Tab, count: number) => {
    const text = t(`nav.orders.${id}`);
    return loaded && !activity.data?.more ? t('nav.orders.withCount', { label: text, count }) : text;
  };
  const rows = tab === 'running' ? running : done;
  const nothing = tab === 'running' ? !reply.length && !running.length : !done.length;

  return (
    <Screen scroll refreshing={activity.refreshing} onRefresh={() => void activity.refresh()} contentStyle={styles.content}>
      {headerAction}
      {/* This tab is what the person asked for; a technician's or a company's jobs and offers have their own list. */}
      {isServiceProvider(user) ? (
        <Card padded={false}>
          <ListItem leading="construct-outline" title={t('account.menu.jobs')} subtitle={t('account.menu.jobsHint')} onPress={() => router.push('/provider')} />
        </Card>
      ) : null}
      <View style={styles.filters}>
        <SegmentedTabs<Tab>
          value={tab}
          onChange={pickTab}
          style={styles.flex}
          options={[
            { key: 'running', label: label('running', reply.length + running.length) },
            { key: 'done', label: label('done', done.length) },
          ]}
        />
        {/* Maintenance contracts run between a company and a building (owner, 2026-12-21). */}
        <TypePicker value={filterId} onChange={pickType} hidden={effectiveRole(user) === 'TECHNICIAN' ? 'contracts' : undefined} />
      </View>

      {activity.data?.partial ? (
        <Text variant="caption" tone="warning">
          {t('nav.orders.partial')}
        </Text>
      ) : null}

      {activity.error && !activity.data ? (
        <ErrorState error={activity.error} onRetry={() => void activity.reload()} />
      ) : !loaded ? (
        <View style={styles.skeleton}>
          <ListSkeleton rows={4} height={120} />
        </View>
      ) : views.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={t('nav.orders.emptyTitle')}
          message={t('nav.orders.emptyMessage')}
          action={{ label: t('nav.orders.emptyAction'), onPress: newRequest, icon: 'add' }}
        />
      ) : nothing ? (
        <EmptyState icon="receipt-outline" title={t(tab === 'running' ? 'nav.orders.noRunning' : 'nav.orders.noDone')} message={t(tab === 'running' ? 'nav.orders.noRunningHint' : 'nav.orders.noDoneHint')} />
      ) : (
        <>
          {tab === 'running' && reply.length ? (
            <View style={styles.section}>
              <View style={styles.titleRow}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('roleHome.needsReply')}
                </Text>
                <View style={[styles.count, { backgroundColor: theme.colors.signal }]}>
                  <Text variant="small" tabular style={[styles.countText, { color: theme.colors.onSignal }]}>
                    {String(reply.length)}
                  </Text>
                </View>
              </View>
              {reply.map((v, i) => (
                <ReplyCard key={v.key} view={v.view} primary={i === 0} />
              ))}
            </View>
          ) : null}
          {rows.length ? (
            <View style={styles.section}>
              {tab === 'running' && reply.length ? (
                <Text variant="subheading" accessibilityRole="header">
                  {t('nav.orders.follow')}
                </Text>
              ) : null}
              <ActivityRows views={rows.slice(0, limit)} />
              {rows.length > limit ? <Button label={t('nav.orders.more')} variant="outline" onPress={() => setLimit((n) => n + STEP)} /> : null}
            </View>
          ) : null}
        </>
      )}

      {loaded && views.length > 0 && seeAll ? (
        <Button label={t('nav.orders.seeAll')} variant="ghost" onPress={() => router.push(seeAll as Href)} />
      ) : loaded && activity.data?.more ? (
        <Text variant="small" center>
          {t('nav.orders.newest')}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: 12, gap: 20, paddingBottom: 28 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  countText: { fontWeight: '700', lineHeight: 20 },
  // ListSkeleton brings its own page padding.
  skeleton: { margin: -16 },
  headerBtn: { marginHorizontal: 16, borderRadius: 12 },
});
