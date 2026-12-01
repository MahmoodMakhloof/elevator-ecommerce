/**
 * OWNER: agent "customer-projects" — My quote requests (طلبات عرض السعر) + tracking.
 * Signed in: GET /quote-requests/mine (latest 50, server-capped). Anyone can
 * open a request by reference + mobile, like the web /quote/track page.
 */

import { router, Stack } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { Button, EmptyState, ErrorState, Loading, Screen, Text, projectsApi, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { TrackQuoteForm } from '../../../src/features/projects/quotes/TrackQuoteForm';
import { QuoteRequestCard } from '../../../src/features/projects/quotes/QuoteRequestCard';

export default function ProjectQuotesScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => projectsApi.myQuoteRequests(signal), [], { enabled: signedIn });

  const header = (
    <View style={{ gap: theme.spacing.md }}>
      {/* New quote requests are retired: parts without a price go to the open market. */}
      <Text variant="caption">{t('projects.quotes.retired')}</Text>
      <Button label={t('projects.quotes.askMarket')} icon="megaphone-outline" variant="electric" onPress={() => router.push('/request/new')} fullWidth />
      <TrackQuoteForm />
      {signedIn ? (
        <Text variant="subheading" accessibilityRole="header">
          {t('projects.quotes.mine')}
        </Text>
      ) : null}
      {signedIn && loading ? <Loading inline /> : null}
      {signedIn && error ? <ErrorState error={error} onRetry={reload} /> : null}
    </View>
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.screens.quotes') }} />
      <FlatList
        data={signedIn && !error ? data ?? [] : []}
        keyExtractor={(q: projectsApi.MyQuoteRequest) => q.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
        refreshControl={signedIn ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} /> : undefined}
        renderItem={({ item }: { item: projectsApi.MyQuoteRequest }) => (
          <QuoteRequestCard quote={item} onPress={() => router.push({ pathname: '/project/quotes/[id]', params: { id: item.id } })} />
        )}
        ListEmptyComponent={signedIn && !loading && !error ? <EmptyState icon="document-text-outline" title={t('projects.quotes.empty')} message={t('projects.quotes.emptyHint')} /> : null}
      />
    </Screen>
  );
}
