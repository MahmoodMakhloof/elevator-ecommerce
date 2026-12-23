/**
 * OWNER: agent "business-factory-shared" — In-app notifications inbox (both modes).
 *
 * GET /notifications returns the newest 100 (no paging server-side), so the list
 * is loaded once and polled every 30 s while open. Tapping marks the row read
 * optimistically, then opens the related screen when the app has one.
 */

import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Button, Divider, EmptyState, ErrorState, inReadingOrder, joinList, keepCodes, ListSkeleton, notificationsApi, relativeTime, Screen, SegmentedTabs, Text, toast, type AppNotification, useApi, useI18n, usePolling, useTheme, useUnreadNotifications } from '@montra/core';
import { useBusinessMode } from '../../src/lib/mode';
import { notificationTarget } from '../../src/features/shared/notificationTarget';

type Filter = 'all' | 'unread';

export default function AccountNotificationsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const mode = useBusinessMode();
  const [filter, setFilter] = useState<Filter>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(
    () => notificationsApi.listNotifications({ unreadOnly: filter === 'unread' }),
    [filter],
  );
  usePolling(refresh, 30_000);

  const unread = (data ?? []).filter((n) => !n.read).length;

  const open = (n: AppNotification) => {
    if (!n.read) {
      setData((prev) => prev?.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      // Best effort: a failed mark-read only means the dot comes back on the next refresh.
      notificationsApi
        .markRead(n.id)
        .then((r) => useUnreadNotifications.getState().decrement(r.count))
        .catch(() => undefined);
    }
    const target = notificationTarget(n.link, mode, n.metadata);
    if (target) router.push(target);
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await notificationsApi.markAllRead();
      useUnreadNotifications.getState().setCount(0);
      setData((prev) => (filter === 'unread' ? [] : prev?.map((x) => ({ ...x, read: true }))));
      toast.success(t('shared.notifications.markedAll'));
    } catch {
      toast.error(t('shared.notifications.actionFailed'));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('shared.screens.notifications') }} />
      <View style={[styles.toolbar, { padding: theme.spacing.lg }]}>
        <SegmentedTabs<Filter>
          style={styles.flex}
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: t('shared.notifications.all') },
            { key: 'unread', label: t('shared.notifications.unreadOnly'), badge: filter === 'all' ? unread : undefined },
          ]}
        />
      </View>
      {unread > 0 ? (
        <Button
          label={t('shared.notifications.markAllRead')}
          variant="ghost"
          size="sm"
          icon="checkmark-done-outline"
          loading={markingAll}
          onPress={markAll}
          style={styles.markAll}
        />
      ) : null}
      {loading ? (
        <ListSkeleton />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(n: AppNotification) => n.id}
          renderItem={({ item }: { item: AppNotification }) => <NotificationRow item={item} onPress={() => open(item)} />}
          ItemSeparatorComponent={Divider}
          refreshing={refreshing}
          onRefresh={refresh}
          contentContainerStyle={styles.grow}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title={filter === 'unread' ? t('shared.notifications.emptyUnread') : t('shared.notifications.empty')}
              message={t('shared.notifications.emptyHint')}
              action={{ label: t('common.states.emptyAction'), onPress: () => router.replace('/'), variant: 'outline' }}
            />
          }
        />
      )}
    </Screen>
  );
}

function NotificationRow({ item, onPress }: { item: AppNotification; onPress: () => void }) {
  const { t, locale } = useI18n();
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={joinList([item.read ? null : t('shared.notifications.unreadA11y'), t('shared.notifications.openA11y', { title: item.title })])}
      style={({ pressed }: { pressed: boolean }) => [
        styles.row,
        { paddingHorizontal: spacing.lg, backgroundColor: item.read ? colors.background : colors.accent },
        pressed ? { opacity: 0.75 } : null,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: item.read ? 'transparent' : colors.electric }]} />
      <View style={styles.body}>
        <Text variant={item.read ? 'body' : 'bodyStrong'}>{inReadingOrder(item.title, locale)}</Text>
        {item.message ? <Text variant="caption">{inReadingOrder(keepCodes(item.message), locale)}</Text> : null}
        <Text variant="small">{relativeTime(item.createdAt, t)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 },
  flex: { flex: 1 },
  markAll: { alignSelf: 'flex-end', marginEnd: 8 },
  grow: { flexGrow: 1 },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 12, minHeight: 56 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
  body: { flex: 1, gap: 2 },
});
