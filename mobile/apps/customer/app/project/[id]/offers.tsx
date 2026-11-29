/**
 * OWNER: agent "customer-projects" — Supplier offers and awarding (ترسية).
 * Params: `id` project id
 *
 * The backend never shows a customer the individual supplier offers (they are
 * Montra's internal working material; GET /projects/:id/offers is admin-only).
 * Montra compares them and publishes ONE quotation; awarding the project means
 * accepting that quotation (POST /projects/:id/quote/accept with the quote id
 * on screen — a newer quote answers 409 QUOTE_CHANGED and we reload it).
 * Rejecting asks for a reason (3+ chars) and sends the project back to Montra.
 */

import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';
import {
  Button,
  Card,
  ErrorState,
  Icon,
  Loading,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  formatMoney,
  isApiError,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { QuotationCard } from '../../../src/features/projects/project/QuotationCard';
import { ProjectOrdersList } from '../../../src/features/projects/project/ProjectOrdersList';
import { ReasonSheet } from '../../../src/features/projects/shared/ReasonSheet';

const HOW_STEPS = ['how1', 'how2', 'how3'] as const;

export default function ProjectIdOffersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [accepting, setAccepting] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  const { data, error, loading, refreshing, refresh, reload } = useApi(
    async (signal) => {
      const [project, quote] = await Promise.all([projectsApi.getProject(id, signal), projectsApi.getProjectQuote(id, signal)]);
      return { project, quote };
    },
    [id],
    { enabled: !!id },
  );

  const title = <Stack.Screen options={{ title: t('projects.screens.offers') }} />;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !data) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const { project, quote } = data;
  const awarded = project.status === 'ORDERED' || project.projectOrders.length > 0;

  const award = async (q: projectsApi.ProjectQuote) => {
    setAccepting(true);
    try {
      await projectsApi.acceptProjectQuote(id, q.id);
      toast.success(t('projects.quotation.awarded'));
      await refresh();
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        // A newer quotation replaced this one while it was on screen: show it before anything else.
        toast.info(t('projects.quotation.changed'));
        await refresh();
      } else {
        toast.error(apiErrorMessage(err, t('projects.quotation.acceptFailed')));
      }
    } finally {
      setAccepting(false);
    }
  };

  const confirmAward = () => {
    if (!quote) return;
    Alert.alert(
      t('projects.quotation.confirmTitle'),
      t('projects.quotation.confirmMessage', {
        price: formatMoney(quote.customerPrice, projectsApi.DEFAULT_CURRENCY, null, locale),
        days: quote.deliveryDays,
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('projects.quotation.accept'), onPress: () => void award(quote) },
      ],
    );
  };

  const reject = async (reason: string) => {
    try {
      await projectsApi.rejectProjectQuote(id, reason);
      setRejectOpen(false);
      toast.success(t('projects.quotation.rejected'));
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.quotation.rejectFailed')));
    }
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <Text variant="heading" numberOfLines={2}>
        {project.name}
      </Text>

      {!project.bomConfirmedAt && !awarded ? (
        <Card>
          <View style={{ gap: theme.spacing.sm }}>
            <Text variant="subheading">{t('projects.quotation.needsConfirmTitle')}</Text>
            <Text variant="caption">{t('projects.quotation.needsConfirmHint')}</Text>
            <Button label={t('projects.quotation.backToBom')} variant="outline" onPress={() => router.back()} />
          </View>
        </Card>
      ) : (
        <QuotationCard quote={quote} onAccept={confirmAward} onReject={() => setRejectOpen(true)} accepting={accepting} />
      )}

      {awarded && project.projectOrders.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionHeader title={project.projectOrders.length > 1 ? t('projects.orders.titleMany') : t('projects.orders.title')} />
          <ProjectOrdersList orders={project.projectOrders} />
        </View>
      ) : null}

      <Card>
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' }}>
            <Icon name="shield-checkmark-outline" size={20} color={theme.colors.primary} />
            <Text variant="subheading">{t('projects.quotation.howTitle')}</Text>
          </View>
          {HOW_STEPS.map((k, i) => (
            <Text key={k} variant="caption">
              {`${i + 1}. ${t(`projects.quotation.${k}`)}`}
            </Text>
          ))}
        </View>
      </Card>

      <ReasonSheet
        visible={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={t('projects.quotation.rejectTitle')}
        message={t('projects.quotation.rejectHint')}
        confirmLabel={t('projects.quotation.reject')}
        minLength={3}
        required
        onConfirm={reject}
      />
    </Screen>
  );
}
