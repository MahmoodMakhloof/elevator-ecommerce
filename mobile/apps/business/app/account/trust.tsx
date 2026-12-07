/**
 * «ملف الثقة» — the signed-in trader's / factory's own trust profile (GET /trust/me), exactly as the public
 * sees it (docs/TRUST_PROFILE.md). Same card as the customer app (`TrustCardView` in @montra/core).
 */
import { Stack } from 'expo-router';
import { EmptyState, ErrorState, Loading, Screen, TrustCardView, trustApi, useApi, useI18n } from '@montra/core';

export default function TrustProfileScreen() {
  const { t } = useI18n();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => trustApi.getTrust({ by: 'me' }, signal), []);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('common.trust.title') }} />
      {/* 404 (nothing public to show yet) → null: an empty state, not an error. */}
      {data ? <TrustCardView trust={data} title={false} /> : <EmptyState icon="shield-checkmark-outline" title={t('seller.trust.emptyTitle')} message={t('seller.trust.emptyBody')} />}
    </Screen>
  );
}
