/**
 * OWNER: agent "customer-market" — «الرسائل» tab (docs/UX_IA.md §1): the assistant,
 * support on WhatsApp (owner decision: no in-app chat in year 1), the «هل اشتريت؟»
 * deal prompts pinned on top while unread, then the in-app notifications
 * (mark read, open the related screen). `/notifications` redirects here.
 * The API returns the newest 100 at once (no paging). Reads are optimistic:
 * the row turns read immediately and is restored if the call fails.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, Tabs, useFocusEffect } from 'expo-router';
import { Card, Divider, EmptyState, errorMessage, ErrorState, Icon, inReadingOrder, keepCodes, ListItem, ListSkeleton, notificationsApi, relativeTime, Screen, SectionHeader, Text, toast, type AppNotification, type IconName, useApi, useI18n, useSession, useTheme, useUnreadNotifications } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { useSupportChat } from '../../src/features/account/links';
import { notificationTarget } from '../../src/features/market/notificationTarget';

/** «هل اشتريت؟» prompts (backend market-deals.service.ts: metadata.action = 'deal'). */
const isDealPrompt = (n: AppNotification) => n.metadata?.action === 'deal';

function iconFor(n: AppNotification): IconName {
  if (isDealPrompt(n)) return 'help-circle-outline';
  if (n.type === 'PART_OFFER_RECEIVED') return 'pricetag-outline';
  if (n.type.startsWith('PRO_VERIFICATION')) return 'shield-checkmark-outline';
  if (n.type.startsWith('ORDER')) return 'cube-outline';
  return 'notifications-outline';
}

export default function InboxScreen() {
  const chat = useSupportChat();
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(() => notificationsApi.listNotifications(), [], {
    enabled: signedIn,
  });
  const [markingAll, setMarkingAll] = useState(false);
  const focusedOnce = useRef(false);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // A tab stays mounted: pick up new notifications each time it is shown.
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current && useSession.getState().status === 'signedIn') void refreshRef.current();
      focusedOnce.current = true;
    }, []),
  );
  const unread = (data ?? []).filter((n) => !n.read).length;
  // Unanswered deal prompts sit on top; once read they fall back into the list.
  const deals = useMemo(() => (data ?? []).filter((n) => !n.read && isDealPrompt(n)), [data]);
  const rest = useMemo(() => (data ?? []).filter((n) => n.read || !isDealPrompt(n)), [data]);

  const setRead = (ids: string[] | 'all', read: boolean) =>
    setData((list) => list?.map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, read } : n)));

  const open = (n: AppNotification) => {
    if (!n.read) {
      setRead([n.id], true);
      notificationsApi
        .markRead(n.id)
        .then((r) => useUnreadNotifications.getState().decrement(r.count))
        .catch(() => setRead([n.id], false));
    }
    const target = notificationTarget(n);
    if (target) router.push(target);
  };

  const markAll = async () => {
    const before = data;
    setMarkingAll(true);
    setRead('all', true);
    try {
      await notificationsApi.markAllRead();
      useUnreadNotifications.getState().setCount(0);
      toast.success(t('market.notifications.markAllDone'));
    } catch (err) {
      setData(() => before);
      toast.error(`${t('market.notifications.failed')} ${errorMessage(err, t)}`);
    } finally {
      setMarkingAll(false);
    }
  };

  const header = (
    <Tabs.Screen
      options={{
        headerRight:
          unread > 0
            ? () => (
                <Pressable
                  onPress={() => void markAll()}
                  disabled={markingAll}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('market.notifications.markAll')}
                  style={styles.headerBtn}
                >
                  <Icon name="checkmark-done" size={24} color={c.electric} />
                </Pressable>
              )
            : undefined,
      }}
    />
  );

  // Assistant and support: available to guests too.
  const help = (
    <Card padded={false}>
      <ListItem
        leading="chatbubble-ellipses-outline"
        title={t('nav.inbox.assistant')}
        subtitle={t('nav.inbox.assistantHint')}
        onPress={() => router.push('/project/assistant')}
      />
      <Divider />
      <ListItem leading="chatbubbles-outline" title={t('account.support.title')} subtitle={t('account.support.menuHint')} onPress={() => router.push('/support')} />
      {chat ? (
        <>
          <Divider />
          <ListItem leading="logo-whatsapp" title={t('nav.inbox.support')} subtitle={t('nav.inbox.supportHint')} onPress={() => chat()} />
        </>
      ) : null}
    </Card>
  );

  const row = (item: AppNotification) => (
    <Pressable
      onPress={() => open(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.read ? '' : `${t('market.notifications.unread')}: `}${item.title}. ${item.message}`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? c.muted : item.read ? c.background : c.accent, paddingHorizontal: theme.spacing.lg },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: c.card }]}>
        <Icon name={iconFor(item)} size={20} color={c.primary} />
      </View>
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {inReadingOrder(item.title, locale)}
        </Text>
        <Text variant="caption" numberOfLines={3}>
          {inReadingOrder(keepCodes(item.message), locale)}
        </Text>
        <Text variant="small">{relativeTime(item.createdAt, t)}</Text>
      </View>
      {!item.read ? <View style={[styles.dot, { backgroundColor: c.electric }]} /> : null}
    </Pressable>
  );

  if (!signedIn) {
    return (
      <Screen scroll>
        {header}
        {help}
        <SignInPrompt title={t('market.notifications.signIn')} />
      </Screen>
    );
  }

  const listHeader = (
    <View style={styles.header}>
      <View style={{ paddingHorizontal: theme.spacing.lg }}>{help}</View>
      {deals.length > 0 ? (
        <View style={styles.deals}>
          <View style={{ paddingHorizontal: theme.spacing.lg }}>
            <SectionHeader title={t('nav.inbox.deals')} />
            <Text variant="caption" tone="muted">
              {t('nav.inbox.dealsHint')}
            </Text>
          </View>
          {deals.map((n) => (
            <View key={n.id}>{row(n)}</View>
          ))}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: theme.spacing.lg }}>
        <SectionHeader title={t('nav.inbox.notifications')} />
      </View>
    </View>
  );

  return (
    <Screen padded={false}>
      {header}
      {loading ? (
        <ListSkeleton />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => void reload()} />
      ) : (
        <FlatList
          data={rest}
          keyExtractor={(n: AppNotification) => n.id}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          ListHeaderComponent={listHeader}
          contentContainerStyle={rest.length === 0 ? styles.grow : undefined}
          ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: c.border }]} />}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title={t('market.notifications.emptyTitle')}
              message={t('market.notifications.emptyMessage')}
              action={{ label: t('market.list.emptyAction'), onPress: () => router.push('/request/new'), icon: 'camera' }}
            />
          }
          renderItem={({ item }: { item: AppNotification }) => row(item)}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 12, paddingTop: 16 },
  deals: { gap: 8 },
  grow: { flexGrow: 1 },
  sep: { height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, minHeight: 64 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  headerBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
