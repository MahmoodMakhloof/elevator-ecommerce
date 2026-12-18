/**
 * OWNER: foundation — «طلباتي» tab (docs/UX_IA.md §1): everything the user asked
 * for in one list, newest activity first, with type filter chips. Merged
 * client-side from the list endpoints of the dedicated screens (see
 * src/features/orders/activity.ts); every row opens the existing `[id]` screen.
 * A type filter ends with «عرض الكل» to the full list screen of that type.
 * The route stays `/requests` (app links map /market/requests here).
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Tabs, useFocusEffect, type Href } from 'expo-router';
import { Button, Chip, EmptyState, ErrorState, Icon, ListSkeleton, Screen, Text, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ActivityRow } from '../../src/features/orders/ActivityRow';
import { ACTIVITY_FILTERS, useMyActivity, type ActivityFilterId, type ActivityItem, type ActivityKind } from '../../src/features/orders/activity';

export default function MyOrdersScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const [filterId, setFilterId] = useState<ActivityFilterId>('all');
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

  // While switching filters the previous rows stay in `data`: show only this filter's types.
  const items = useMemo(() => (activity.data?.items ?? []).filter((i) => kinds.includes(i.kind)), [activity.data, kinds]);
  const seeAll = 'seeAll' in filter ? filter.seeAll : null;

  const newRequest = () => router.push('/need');
  const headerAction = (
    <Tabs.Screen
      options={{
        headerRight: () => (
          <Pressable onPress={newRequest} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('nav.orders.new')} style={styles.headerBtn}>
            <Icon name="add-circle" size={28} color={theme.colors.electric} />
          </Pressable>
        ),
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

  const chips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { paddingHorizontal: theme.spacing.lg }]}>
      {ACTIVITY_FILTERS.map((f) => (
        <Chip key={f.id} label={t(`nav.orders.filter.${f.id}`)} selected={f.id === filterId} onPress={() => setFilterId(f.id)} />
      ))}
    </ScrollView>
  );

  const switching = activity.fetching && items.length === 0;

  return (
    <Screen padded={false}>
      {headerAction}
      <View style={[styles.chipsBar, { paddingVertical: theme.spacing.sm }]}>{chips}</View>
      {activity.loading || switching ? (
        <ListSkeleton />
      ) : activity.error && !activity.data ? (
        <ErrorState error={activity.error} onRetry={() => void activity.reload()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i: ActivityItem) => i.key}
          contentContainerStyle={[{ padding: theme.spacing.lg }, items.length === 0 && styles.grow]}
          ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
          renderItem={({ item }: { item: ActivityItem }) => <ActivityRow item={item} showKind={filterId === 'all' || kinds.length > 1} />}
          refreshing={activity.refreshing}
          onRefresh={() => void activity.refresh()}
          ListHeaderComponent={
            activity.data?.partial ? (
              <Text variant="caption" tone="warning" style={styles.partial}>
                {t('nav.orders.partial')}
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title={t('nav.orders.emptyTitle')}
              message={t('nav.orders.emptyMessage')}
              action={{ label: t('nav.orders.emptyAction'), onPress: newRequest, icon: 'add' }}
            />
          }
          ListFooterComponent={
            seeAll && items.length > 0 ? (
              <View style={styles.footer}>
                <Button label={t('nav.orders.seeAll')} variant="outline" size="sm" onPress={() => router.push(seeAll as Href)} />
              </View>
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  chipsBar: {},
  chips: { gap: 8 },
  partial: { marginBottom: 12 },
  footer: { alignItems: 'center', paddingTop: 16 },
  headerBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
