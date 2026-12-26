/**
 * «تذاكر الدعم» — the customer's support tickets (same API as the web /support
 * and the business app: GET /support/tickets, no server paging). Status chips
 * filter locally. «تذكرة جديدة» opens /support/new; WhatsApp support stays as
 * a secondary action. Reached from the Account tab and the Inbox.
 */

import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  Button,
  Chip,
  cabinApi,
  Divider,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  relativeTime,
  Screen,
  Text,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { useSupportChat } from '../../src/features/account/links';
import { GuestGate } from '../../src/components/GuestGate';
import { TicketStatusBadge } from '../../src/features/support/TicketStatusBadge';
import { CUSTOMER_SUPPORT_CATEGORIES } from '../../src/features/support/categories';

type Filter = 'all' | cabinApi.SupportStatus;
const FILTERS: Filter[] = ['all', 'OPEN', 'PENDING', 'RESOLVED', 'CLOSED'];

export default function SupportTicketsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const signedIn = useSession((s) => s.status === 'signedIn');
  const chat = useSupportChat();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => cabinApi.listTickets(signal), [], { enabled: signedIn });

  const tickets = useMemo(() => {
    const sorted = [...(data ?? [])].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return filter === 'all' ? sorted : sorted.filter((x) => x.status === filter);
  }, [data, filter]);

  if (!signedIn) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('account.support.title') }} />
        <GuestGate />
      </Screen>
    );
  }

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}>
          <Button label={t('account.support.newTicket')} icon="add" variant="electric" fullWidth onPress={() => router.push('/support/new')} />
          {chat ? (
            <Button label={t('account.support.whatsapp')} icon="logo-whatsapp" variant="ghost" fullWidth onPress={() => chat()} />
          ) : null}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('account.support.title') }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { padding: theme.spacing.lg }]} style={styles.chipsBar}>
        {FILTERS.map((f) => (
          <Chip
            key={f}
            label={f === 'all' ? t('account.support.filterAll') : t(`account.support.status.${f}`)}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </ScrollView>
      {loading ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(x: cabinApi.SupportTicket) => x.id}
          renderItem={({ item }: { item: cabinApi.SupportTicket }) => <TicketRow ticket={item} />}
          ItemSeparatorComponent={Divider}
          refreshing={refreshing}
          onRefresh={refresh}
          contentContainerStyle={styles.grow}
          ListHeaderComponent={
            <Text variant="caption" style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm }}>
              {t('account.support.intro')}
            </Text>
          }
          ListEmptyComponent={<EmptyState icon="chatbubbles-outline" title={t('account.support.empty')} message={t('account.support.emptyHint')} />}
        />
      )}
    </Screen>
  );
}

function TicketRow({ ticket }: { ticket: cabinApi.SupportTicket }) {
  const { t } = useI18n();
  const { colors, spacing } = useTheme();
  const category =
    ticket.category && (CUSTOMER_SUPPORT_CATEGORIES as readonly string[]).includes(ticket.category)
      ? t(`account.support.categories.${ticket.category}`)
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('account.support.openTicketA11y', { title: ticket.title })}
      onPress={() => router.push({ pathname: '/support/[id]', params: { id: ticket.id } })}
      style={({ pressed }: { pressed: boolean }) => [styles.row, { paddingHorizontal: spacing.lg }, pressed ? { opacity: 0.7 } : null]}
    >
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {ticket.title}
        </Text>
        <Text variant="caption" numberOfLines={2}>
          {ticket.message}
        </Text>
        <View style={styles.meta}>
          <TicketStatusBadge status={ticket.status} />
          {category ? <Text variant="small">{category}</Text> : null}
          <Text variant="small">{relativeTime(ticket.updatedAt, t)}</Text>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textMuted} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chipsBar: { flexGrow: 0 },
  chips: { gap: 8 },
  grow: { flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, minHeight: 64 },
  body: { flex: 1, gap: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});
