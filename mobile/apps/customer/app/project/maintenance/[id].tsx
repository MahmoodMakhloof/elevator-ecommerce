/**
 * OWNER: agent "customer-projects" — Maintenance contract detail.
 * Params: `id`
 *
 * GET /maintenance/:id: contract terms, monthly invoices (transfer + receipt
 * via POST …/invoices/:invoiceId/receipt), visits with technician reports,
 * and a renewal request (Montra arranges the new contract).
 */

import { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';
import {
  Button,
  Card,
  ErrorState,
  Loading,
  Price,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  formatDate,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useTheme,
  listSeparator,
  useSession,
} from '@montra/core';
import { StatusBadge } from '../../../src/features/projects/shared/StatusBadge';
import { InfoRow } from '../../../src/features/projects/shared/InfoRow';
import { BankDetailsCard } from '../../../src/features/projects/shared/BankDetailsCard';
import { InvoiceCard } from '../../../src/features/projects/services/InvoiceCard';
import { GuestGate } from '../../../src/components/GuestGate';

export default function MaintenanceContractScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [renewing, setRenewing] = useState(false);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: m, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => projectsApi.maintenanceContract(id, signal), [id], { enabled: signedIn && !!id });

  const title = <Stack.Screen options={{ title: t('projects.screens.maintenance') }} />;
  if (!signedIn) return <Screen>{title}<GuestGate /></Screen>;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !m) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const invoices = [...m.invoices].sort((a, b) => b.periodIndex - a.periodIndex);
  const visits = [...m.visits].sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());
  const hasPayable = invoices.some((i) => i.status === 'UNPAID' || i.status === 'RECEIPT_SUBMITTED');

  const renew = () =>
    Alert.alert(t('projects.maintenance.renewTitle'), t('projects.maintenance.renewMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('projects.maintenance.renew'),
        onPress: async () => {
          setRenewing(true);
          try {
            setData(await projectsApi.requestMaintenanceRenewal(id));
            toast.success(t('projects.maintenance.renewSent'));
          } catch (err) {
            toast.error(apiErrorMessage(err, t('projects.services.actionFailed')));
          } finally {
            setRenewing(false);
          }
        },
      },
    ]);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <Card>
        <View style={{ gap: theme.spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Text variant="heading" style={{ flex: 1 }}>{t('projects.maintenance.contractTitle', { ref: m.referenceCode })}</Text>
            <StatusBadge kind="maintenance" status={m.status} />
          </View>
          <InfoRow label={t('projects.maintenance.period')} value={`${formatDate(m.startDate, locale)} – ${formatDate(m.endDate, locale)}`} />
          <InfoRow label={t('projects.maintenance.perMonth')} value={<Price amount={m.monthlyPrice} currency={projectsApi.DEFAULT_CURRENCY} />} />
          <InfoRow label={t('projects.maintenance.contractTotal')} value={<Price amount={m.contractTotal} currency={projectsApi.DEFAULT_CURRENCY} />} />
          <InfoRow label={t('projects.maintenance.terms')} value={t('projects.maintenance.termsValue', { months: m.contractMonths, visits: m.visitsPerMonth })} />
          <Text variant="caption">{[m.street, m.landmark, m.city, m.governorate].filter(Boolean).join(listSeparator())}</Text>
          {m.cancelReason ? <Text variant="caption" tone="danger">{m.cancelReason}</Text> : null}
        </View>
      </Card>

      {m.status !== 'CANCELLED' ? (
        m.autoRenew ? (
          <Text variant="caption" tone="success">{t('projects.maintenance.renewRequested')}</Text>
        ) : (
          <Button label={t('projects.maintenance.renew')} variant="outline" icon="refresh-outline" onPress={renew} loading={renewing} fullWidth />
        )
      ) : null}

      <SectionHeader title={t('projects.maintenance.invoices')} />
      {hasPayable ? <BankDetailsCard load={(signal) => projectsApi.servicePaymentDetails(signal)} /> : null}
      {invoices.length === 0 ? <Text variant="caption">{t('projects.maintenance.noInvoices')}</Text> : null}
      {invoices.map((inv) => (
        <InvoiceCard
          key={inv.id}
          invoice={inv}
          onSubmit={async (input) => setData(await projectsApi.submitInvoiceReceipt(id, inv.id, { receiptUrl: input.receiptUrl, reference: input.reference || undefined }))}
        />
      ))}

      <SectionHeader title={t('projects.maintenance.visits')} />
      {visits.length === 0 ? <Text variant="caption">{t('projects.maintenance.noVisits')}</Text> : null}
      {visits.map((v) => (
        <Card key={v.id}>
          <View style={{ gap: theme.spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <Text variant="bodyStrong" style={{ flex: 1 }}>{formatDate(v.scheduledFor, locale)}</Text>
              <StatusBadge kind="visit" status={v.status} />
            </View>
            {v.technicianName ? <Text variant="caption">{t('projects.maintenance.technician', { name: v.technicianName })}</Text> : null}
            {v.report ? <Text variant="body" selectable>{v.report}</Text> : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}
