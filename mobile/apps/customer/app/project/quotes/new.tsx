/**
 * OWNER: agent "customer-projects" — Manual quote requests are retired for new use
 * (backend 410 QUOTE_REQUESTS_RETIRED, docs/STORE.md "Unpriced items"). This route
 * stays so old links land somewhere useful: it points to the open market, where
 * traders price a multi-line request.
 */

import { router, Stack } from 'expo-router';
import { EmptyState, Screen, useI18n } from '@montra/core';

export default function QuoteRequestRetiredScreen() {
  const { t } = useI18n();
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('projects.hub.quotes') }} />
      <EmptyState
        icon="megaphone-outline"
        title={t('projects.quotes.retiredTitle')}
        message={t('projects.quotes.retired')}
        action={{ label: t('projects.quotes.askMarket'), onPress: () => router.replace('/request/new'), icon: 'megaphone-outline' }}
      />
    </Screen>
  );
}
