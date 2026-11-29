/**
 * OWNER: agent "customer-projects" — Quote request detail and Montra's answer.
 * Params: `id` (own request), or `token` (right after submitting), or
 * `ref` + `phone` with id="track" (tracking). See quoteAccess.ts.
 *
 * Accepting turns the quote into an order handled by the Montra team
 * (status ACCEPTED → PREPARING → SHIPPED → DELIVERED); declining asks for an
 * optional reason; a request not priced yet can be withdrawn.
 */

import { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';
import {
  Button,
  Card,
  ErrorState,
  Loading,
  Screen,
  Text,
  apiErrorMessage,
  formatDate,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
  listSeparator,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { StatusBadge } from '../../../src/features/projects/shared/StatusBadge';
import { InfoRow } from '../../../src/features/projects/shared/InfoRow';
import { ReasonSheet } from '../../../src/features/projects/shared/ReasonSheet';
import { QuoteLines } from '../../../src/features/projects/quotes/QuoteLines';
import { accessFromParams, type QuoteRouteParams } from '../../../src/features/projects/quotes/quoteAccess';

export default function ProjectQuotesIdScreen() {
  const params = useLocalSearchParams<QuoteRouteParams & { created?: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const access = accessFromParams(params);
  // An id-only link needs the owner's session; token / ref+phone work for guests.
  const needsSession = !!access && 'id' in access && !signedIn;
  const [accepting, setAccepting] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);

  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(
    (signal) => projectsApi.viewQuoteRequest(access!, signal),
    [params.id, params.token, params.ref, params.phone],
    { enabled: !!access && !needsSession },
  );

  const title = <Stack.Screen options={{ title: t('projects.screens.quote') }} />;
  if (!access) return <Screen>{title}<ErrorState message={t('projects.quotes.notFound')} /></Screen>;
  if (needsSession) return <Screen>{title}<SignInPrompt /></Screen>;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !data) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const q = data;
  const accept = () =>
    Alert.alert(t('projects.quotes.acceptTitle'), t('projects.quotes.acceptMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('projects.quotes.accept'),
        onPress: async () => {
          setAccepting(true);
          try {
            setData(await projectsApi.acceptQuoteRequest(access));
            toast.success(t('projects.quotes.accepted'));
          } catch (err) {
            toast.error(apiErrorMessage(err, t('projects.quotes.actionFailed')));
            await refresh();
          } finally {
            setAccepting(false);
          }
        },
      },
    ]);

  const decline = async (reason: string) => {
    try {
      setData(await projectsApi.declineQuoteRequest(access, reason));
      setDeclineOpen(false);
      toast.success(q.status === 'NEW' ? t('projects.quotes.withdrawn') : t('projects.quotes.declined'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.quotes.actionFailed')));
    }
  };

  const status = q.expired ? 'EXPIRED' : q.status;
  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      {params.created ? (
        <Card>
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="subheading" tone="success">{t('projects.quotes.sentTitle')}</Text>
            <Text variant="caption">{t('projects.quotes.sentHint', { ref: q.reference })}</Text>
          </View>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Text variant="title" selectable style={{ flex: 1, writingDirection: 'ltr', textAlign: 'left' }}>
          {q.reference}
        </Text>
        <StatusBadge kind="quote" status={status} />
      </View>
      <Text variant="caption">{t(`projects.quotes.statusHint.${status}`)}</Text>

      <QuoteLines quote={q} />

      {q.status !== 'NEW' ? (
        <Card>
          <View style={{ gap: theme.spacing.xs }}>
            {q.deliveryDays != null ? <InfoRow label={t('projects.quotes.delivery')} value={t('projects.quotation.delivery', { count: q.deliveryDays })} /> : null}
            {q.validUntil ? <InfoRow label={t('projects.quotes.validUntil')} value={formatDate(q.validUntil, locale)} /> : null}
            <InfoRow label={t('projects.quotes.payment')} value={t(`projects.quotes.paymentPref.${q.paymentPreference}`)} />
            {q.paid ? <InfoRow label={t('projects.quotes.paidLabel')} value={t('common.yes')} /> : null}
            {q.customerNote ? <Text variant="body">{q.customerNote}</Text> : null}
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="subheading">{t('projects.quotes.deliveryTo')}</Text>
          <Text variant="body">{q.contactName}</Text>
          <Text variant="caption" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>{q.phone}</Text>
          <Text variant="caption">{[q.address, q.city, q.governorate].filter(Boolean).join(listSeparator())}</Text>
          {q.notes ? <Text variant="caption">{q.notes}</Text> : null}
        </View>
      </Card>

      {q.canAccept ? <Button label={t('projects.quotes.accept')} variant="electric" icon="checkmark-circle-outline" onPress={accept} loading={accepting} fullWidth /> : null}
      {q.canDecline ? (
        <Button
          label={q.status === 'NEW' ? t('projects.quotes.withdraw') : t('projects.quotes.decline')}
          variant="ghost"
          onPress={() => setDeclineOpen(true)}
          disabled={accepting}
          fullWidth
        />
      ) : null}

      <ReasonSheet
        visible={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title={q.status === 'NEW' ? t('projects.quotes.withdrawTitle') : t('projects.quotes.declineTitle')}
        confirmLabel={q.status === 'NEW' ? t('projects.quotes.withdraw') : t('projects.quotes.decline')}
        onConfirm={decline}
      />
    </Screen>
  );
}
