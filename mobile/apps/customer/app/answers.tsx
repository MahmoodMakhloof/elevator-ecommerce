/**
 * «بانتظار إجابتك» (v10 buyer #4): every deal question and rating waiting for
 * me (GET /me/pending-answers), newest first, filtered by «الصفقات» / «التقييمات».
 * Each row opens the screen that answers it (src/features/answers/pending.ts);
 * the list reloads when the screen regains focus. Reached from the Home banner
 * and the Account row (both show the count).
 */

import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  EmptyState,
  ErrorState,
  Icon,
  ListSkeleton,
  Screen,
  SegmentedTabs,
  Text,
  relativeTime,
  useI18n,
  useTheme,
  type IconName,
  type PendingAnswer,
  type PendingAnswerType,
} from '@montra/core';
import { SignInPrompt } from '../src/components/SignInPrompt';
import { DEAL_TYPES, answerHref, usePendingAnswers } from '../src/features/answers/pending';

type Filter = 'all' | 'deals' | 'ratings';

const ICONS: Record<PendingAnswerType, IconName> = {
  MARKET_DEAL: 'bag-check-outline',
  JOB_DEAL: 'construct-outline',
  PROFILE_DEAL: 'person-outline',
  USED_DEAL: 'pricetag-outline',
  RATE_TRADER: 'star-outline',
  RATE_PROVIDER: 'star-outline',
  RATE_TENDER: 'star-outline',
};

export default function PendingAnswersScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const pending = usePendingAnswers();
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const items = useMemo(() => {
    const all = pending.data?.items ?? [];
    if (filter === 'deals') return all.filter((a) => DEAL_TYPES.includes(a.type));
    if (filter === 'ratings') return all.filter((a) => !DEAL_TYPES.includes(a.type));
    return all;
  }, [pending.data, filter]);
  const deals = (pending.data?.items ?? []).filter((a) => DEAL_TYPES.includes(a.type)).length;
  const ratings = (pending.data?.total ?? 0) - deals;

  const title = <Stack.Screen options={{ title: t('buyer.answers.title') }} />;
  if (!pending.signedIn) {
    return (
      <Screen padded={false}>
        {title}
        <SignInPrompt />
      </Screen>
    );
  }
  if (pending.loading && !pending.data) {
    return (
      <Screen padded={false}>
        {title}
        <ListSkeleton rows={5} />
      </Screen>
    );
  }
  if (pending.error && !pending.data) {
    return (
      <Screen padded={false}>
        {title}
        <ErrorState error={pending.error} onRetry={() => void pending.reload()} />
      </Screen>
    );
  }

  const refresh = async () => {
    setRefreshing(true);
    await pending.reload();
    setRefreshing(false);
  };

  const row = (a: PendingAnswer) => {
    const label = t(`buyer.answers.types.${a.type}`);
    return (
      <Pressable
        onPress={() => router.push(answerHref(a))}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${a.title}`}
        style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.muted : c.card, borderRadius: theme.radius.lg, borderColor: c.border }]}
      >
        <View style={[styles.icon, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
          <Icon name={ICONS[a.type] ?? 'help-circle-outline'} size={20} color={c.actionText} />
        </View>
        <View style={styles.flex}>
          <Text variant="label">{label}</Text>
          <Text variant="body" numberOfLines={2}>
            {a.title}
          </Text>
          <Text variant="caption" tone="muted">
            {relativeTime(a.dueAt, t)}
          </Text>
        </View>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
    );
  };

  return (
    <Screen padded={false}>
      {title}
      <FlatList
        data={items}
        keyExtractor={(a) => `${a.type}:${a.id}`}
        renderItem={({ item }) => row(item)}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="body" tone="muted">
              {t('buyer.answers.intro')}
            </Text>
            {(pending.data?.total ?? 0) > 0 ? (
              <SegmentedTabs<Filter>
                value={filter}
                onChange={setFilter}
                options={[
                  { key: 'all', label: t('buyer.answers.all'), badge: pending.data?.total || undefined },
                  { key: 'deals', label: t('buyer.answers.deals'), badge: deals || undefined },
                  { key: 'ratings', label: t('buyer.answers.ratings'), badge: ratings || undefined },
                ]}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={<EmptyState icon="checkmark-done-outline" title={t('buyer.answers.empty')} message={t('buyer.answers.emptyHint')} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, flexGrow: 1 },
  header: { gap: 12, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 72, borderWidth: StyleSheet.hairlineWidth },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});
