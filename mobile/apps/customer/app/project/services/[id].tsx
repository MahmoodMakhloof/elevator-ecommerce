/**
 * OWNER: agent "customer-projects" — Service request detail.
 * Params: `id`
 *
 * Follows the backend state machine (service-request.state.ts):
 * PENDING_PAYMENT / RECEIPT_SUBMITTED → pay the inspection fee + upload receipt;
 * PAID / SCHEDULED → visit date and engineer; INSPECTED → report;
 * QUOTED → accept (pins the revision) or decline; ACCEPTED → pay the job
 * deposit + receipt; IN_PROGRESS / COMPLETED. Cancel only before the fee is confirmed.
 */

import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Image, Linking, ScrollView, View } from 'react-native';
import {
  Button,
  Card,
  ErrorState,
  Loading,
  Screen,
  Text,
  apiErrorMessage,
  assetUrl,
  formatDate,
  formatMoney,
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
import { ReceiptForm } from '../../../src/features/projects/shared/ReceiptForm';
import { ServiceProgress } from '../../../src/features/projects/services/ServiceProgress';
import { ServiceQuoteCard } from '../../../src/features/projects/services/ServiceQuoteCard';
import { GuestGate } from '../../../src/components/GuestGate';

export default function ServiceRequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [cancelling, setCancelling] = useState(false);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: r, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => projectsApi.serviceRequest(id, signal), [id], { enabled: signedIn && !!id });

  const title = <Stack.Screen options={{ title: t('projects.screens.serviceRequest') }} />;
  if (!signedIn) return <Screen>{title}<GuestGate /></Screen>;
  if (loading) return <Screen>{title}<Loading /></Screen>;
  if (error || !r) return <Screen>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const cur = projectsApi.DEFAULT_CURRENCY;
  const payFee = r.status === 'PENDING_PAYMENT' || r.status === 'RECEIPT_SUBMITTED';
  const payDeposit = r.status === 'ACCEPTED' && (r.depositStatus === 'PENDING' || r.depositStatus === 'RECEIPT_SUBMITTED');
  const onChanged = async (updated?: projectsApi.ServiceRequest) => {
    if (updated) setData(updated);
    else await refresh();
  };

  const cancel = () =>
    Alert.alert(t('projects.services.cancelTitle'), t('projects.services.cancelMessage'), [
      { text: t('common.no'), style: 'cancel' },
      {
        text: t('projects.services.cancel'),
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await projectsApi.cancelServiceRequest(id);
            toast.success(t('projects.services.cancelled'));
            await refresh();
          } catch (err) {
            toast.error(apiErrorMessage(err, t('projects.services.actionFailed')));
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);

  const reportPhotos = (r.reportAttachmentUrls ?? []).map((u) => assetUrl(u)).filter((u): u is string => !!u);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {title}
      <View style={{ gap: theme.spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="title" style={{ flex: 1 }}>{t(`projects.services.type.${r.type}`)}</Text>
          <StatusBadge kind="service" status={r.status} />
        </View>
        <Text variant="caption" selectable style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>{r.referenceCode}</Text>
        <Text variant="caption">{t(`projects.services.statusHint.${r.status}`)}</Text>
      </View>

      <Card><ServiceProgress status={r.status} /></Card>

      {payFee ? (
        <>
          <BankDetailsCard
            load={(signal) => projectsApi.servicePaymentDetails(signal)}
            amountLabel={t('projects.services.feeToPay', { amount: formatMoney(r.inspectionFee, cur, null, locale) })}
          />
          {r.status === 'RECEIPT_SUBMITTED' ? <Text variant="caption" tone="warning">{t('projects.services.receiptReview')}</Text> : null}
          <Card>
            <ReceiptForm
              rejectedReason={r.receiptRejectedReason}
              submitLabel={r.status === 'RECEIPT_SUBMITTED' ? t('projects.payment.replaceReceipt') : undefined}
              onSubmit={async (input) => onChanged(await projectsApi.submitServiceReceipt(id, { receiptUrl: input.receiptUrl, reference: input.reference || undefined }))}
            />
          </Card>
        </>
      ) : null}

      {r.scheduledAt ? (
        <Card>
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="subheading">{t('projects.services.visitTitle')}</Text>
            <InfoRow label={t('projects.services.visitDate')} value={formatDate(r.scheduledAt, locale, true)} />
            {r.engineerName ? <InfoRow label={t('projects.services.engineer')} value={r.engineerName} /> : null}
            {r.engineerPhone ? (
              <Button label={t('common.call')} icon="call-outline" size="sm" variant="outline" onPress={() => void Linking.openURL(`tel:${r.engineerPhone}`)} accessibilityLabel={`${t('common.call')} ${r.engineerName ?? ''}`} />
            ) : null}
          </View>
        </Card>
      ) : null}

      {r.reportFindings ? (
        <Card>
          <View style={{ gap: theme.spacing.sm }}>
            <Text variant="subheading">{t('projects.services.reportTitle')}</Text>
            <Text variant="body" selectable>{r.reportFindings}</Text>
            {reportPhotos.length ? (
              <ScrollView horizontal contentContainerStyle={{ gap: theme.spacing.sm }}>
                {reportPhotos.map((u) => (
                  <Image key={u} source={{ uri: u }} style={{ width: 96, height: 96, borderRadius: theme.radius.md }} accessibilityIgnoresInvertColors />
                ))}
              </ScrollView>
            ) : null}
          </View>
        </Card>
      ) : null}

      <ServiceQuoteCard request={r} onChanged={onChanged} />

      {payDeposit ? (
        <>
          <BankDetailsCard
            load={(signal) => projectsApi.servicePaymentDetails(signal)}
            amountLabel={t('projects.services.depositToPay', { amount: formatMoney(r.depositAmount ?? r.quote?.depositAmount, cur, null, locale) })}
          />
          {r.depositStatus === 'RECEIPT_SUBMITTED' ? <Text variant="caption" tone="warning">{t('projects.services.receiptReview')}</Text> : null}
          <Card>
            <ReceiptForm
              rejectedReason={r.depositRejectedReason}
              submitLabel={r.depositStatus === 'RECEIPT_SUBMITTED' ? t('projects.payment.replaceReceipt') : undefined}
              onSubmit={async (input) => onChanged(await projectsApi.submitServiceDepositReceipt(id, { receiptUrl: input.receiptUrl, reference: input.reference || undefined }))}
            />
          </Card>
        </>
      ) : null}

      {r.type === 'MAINTENANCE_CONTRACT' && (r.status === 'ACCEPTED' || r.status === 'IN_PROGRESS' || r.status === 'COMPLETED') ? (
        <Button label={t('projects.services.viewContracts')} variant="outline" icon="build-outline" onPress={() => router.push('/project/services')} fullWidth />
      ) : null}

      <Card>
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="subheading">{t('projects.services.detailsTitle')}</Text>
          <InfoRow label={t('projects.services.form.buildingType')} value={t(`projects.services.building.${r.buildingType}`)} />
          <InfoRow label={t('projects.services.form.floors')} value={String(r.floors)} />
          {r.stops ? <InfoRow label={t('projects.form.stops')} value={String(r.stops)} /> : null}
          {r.capacityKg ? <InfoRow label={t('projects.form.capacity')} value={t('projects.units.kg', { value: r.capacityKg })} /> : null}
          {r.existingBrand ? <InfoRow label={t('projects.services.form.brand')} value={r.existingBrand} /> : null}
          <InfoRow label={t('projects.services.inspectionFee')} value={formatMoney(r.inspectionFee, cur, null, locale)} />
          {r.preferredDate ? (
            <InfoRow label={t('projects.services.form.day')} value={`${formatDate(r.preferredDate, locale)}${r.preferredSlot ? ` · ${t(`projects.services.slot.${r.preferredSlot}`)}` : ''}`} />
          ) : null}
          <Text variant="caption">{[r.street, r.landmark, r.city, r.governorate].filter(Boolean).join(listSeparator())}</Text>
          {r.problemDescription ? <Text variant="body">{r.problemDescription}</Text> : null}
          {r.cancelReason ? <Text variant="caption" tone="danger">{r.cancelReason}</Text> : null}
        </View>
      </Card>

      {projectsApi.SERVICE_CANCELLABLE.includes(r.status) ? (
        <Button label={t('projects.services.cancel')} variant="ghost" icon="close-circle-outline" onPress={cancel} loading={cancelling} fullWidth />
      ) : null}
    </Screen>
  );
}
