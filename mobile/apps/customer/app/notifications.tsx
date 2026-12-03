/**
 * OWNER: agent "customer-market" — In-app notifications inbox (mark read, open the related screen).
 * The API returns the newest 100 at once (no paging). Reads are optimistic:
 * the row turns read immediately and is restored if the call fails.
 */

import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { EmptyState, errorMessage, ErrorState, Icon, ListSkeleton, notificationsApi, relativeTime, Screen, Text, toast, type AppNotification, type IconName, useApi, useI18n, useSession, useTheme, useUnreadNotifications } from '@montra/core';
import { SignInPrompt } from '../src/components/SignInPrompt';
import { notificationTarget } from '../src/features/market/notificationTarget';

function iconFor(n: AppNotification): IconName {
  if (n.type === 'PART_OFFER_RECEIVED') return 'pricetag-outline';
  if (n.type.startsWith('PRO_VERIFICATION')) return 'shield-checkmark-outline';
  if (n.type.startsWith('ORDER')) return 'cube-outline';
  return 'notifications-outline';
}

export default function NotificationsScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(() => notificationsApi.listNotifications(), [], {
    enabled: signedIn,
  });
  const [markingAll, setMarkingAll] = useState(false);
  const unread = (data ?? []).filter((n) => !n.read).length;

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
    <Stack.Screen
      options={{
        title: t('market.screens.notifications'),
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

  if (!signedIn) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt title={t('market.notifications.signIn')} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {header}
      {loading ? (
        <ListSkeleton />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => void reload()} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(n: AppNotification) => n.id}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          contentContainerStyle={(data ?? []).length === 0 ? styles.grow : undefined}
          ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: c.border }]} />}
          ListEmptyComponent={<EmptyState
              icon="notifications-off-outline"
              title={t('market.notifications.emptyTitle')}
              message={t('market.notifications.emptyMessage')}
              action={{ label: t('market.list.emptyAction'), onPress: () => router.push('/request/new'), icon: 'camera' }}
            />}
          renderItem={({ item }: { item: AppNotification }) => (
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
                  {item.title}
                </Text>
                <Text variant="caption" numberOfLines={3}>
                  {item.message}
                </Text>
                <Text variant="small">{relativeTime(item.createdAt, t)}</Text>
              </View>
              {!item.read ? <View style={[styles.dot, { backgroundColor: c.electric }]} /> : null}
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  sep: { height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, minHeight: 64 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  headerBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
