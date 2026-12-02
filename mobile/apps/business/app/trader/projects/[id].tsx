/**
 * OWNER: agent "business-trader" — Project RFQ detail and my offer.
 * Params: `id` project id
 *
 * There is no supplier offer to submit (see projects/index.tsx): this shows the
 * project specs, the award («تمت الترسية عليك») and fulfils my project order —
 * GET /traders/projects/my-projects/:id, GET /trader/project-orders/:orderId,
 * PATCH …/status (CONFIRMED → SHIPPED → DELIVERED, or CANCELLED with a reason),
 * POST …/delivery-failure while SHIPPED.
 */

import { useState } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  Badge,
  Button,
  Divider,
  ErrorState,
  Loading,
  Price,
  Screen,
  Text,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
  listSeparator,
} from '@montra/core';
import {
  canCancel,
  canReportFailure,
  linePrices,
  nextAction,
  progress,
  type ProjectAction,
} from '../../../src/features/trader/projects/projectLogic';
import { ContactButtons } from '../../../src/features/trader/shared/ContactButtons';
import { PortalLink } from '../../../src/features/trader/shared/PortalLink';
import { ReasonSheet } from '../../../src/features/trader/shared/ReasonSheet';
import { InfoRow, Section } from '../../../src/features/trader/shared/Section';
import { StatusBadge } from '../../../src/features/trader/shared/StatusBadge';
import { Steps } from '../../../src/features/trader/shared/Steps';
import { formatAddress } from '../../../src/features/trader/shared/address';
import { confirmAction } from '../../../src/features/trader/shared/confirm';
import { actionErrorMessage, isConflict } from '../../../src/features/trader/shared/errors';
import { itemName } from '../../../src/features/trader/shared/format';
import { useErrorToast } from '../../../src/features/trader/shared/useErrorToast';

async function loadProject(id: string) {
  const project = await traderApi.myProject(id);
  // The order detail carries customer delivery info and the money view.
  const order = project.order ? await traderApi.getProjectOrder(project.order.id).catch(() => null) : null;
  return { project, order };
}

export default function TraderProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => loadProject(String(id)), [id], { enabled: !!id });
  const [sheet, setSheet] = useState<'cancel' | 'failure' | null>(null);
  const [busy, setBusy] = useState(false);
  useErrorToast(error, !!data);

  const title = <Stack.Screen options={{ title: t('trader.screens.project') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!data) return <Screen padded={false}>{title}<ErrorState error={error} onRetry={reload} /></Screen>;

  const { project, order: detail } = data;
  const summary = project.order;
  const status = String(detail?.status ?? summary?.status ?? '');
  const currency = detail?.currency || summary?.currency || traderApi.STORE_CURRENCY;
  const lines = detail?.items ?? summary?.items ?? [];
  const next = summary ? nextAction(status) : null;
  const address = formatAddress(detail?.shippingAddress, listSeparator(locale));
  const customerName = address?.recipientName || detail?.user?.name || t('trader.common.customer');
  const customerPhone = address?.recipientPhone || detail?.user?.phone || null;

  const runStatus = async (action: ProjectAction, reason?: string) => {
    if (!summary) return;
    setBusy(true);
    try {
      await traderApi.updateProjectOrderStatus(summary.id, action, reason);
      toast.success(t(`trader.projects.updated.${action}`));
      setSheet(null);
      await refresh();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
      if (isConflict(err)) void reload();
    } finally {
      setBusy(false);
    }
  };

  const onNext = async () => {
    if (!next) return;
    const ok = await confirmAction({
      title: t(`trader.projects.confirmTitle.${next}`),
      message: t(`trader.projects.confirmBody.${next}`),
      confirmLabel: t(`trader.projects.actions.${next}`),
    });
    if (ok) await runStatus(next);
  };

  const reportFailure = async (reason: traderApi.ProjectFailureReason | null, notes: string) => {
    if (!summary || !reason) return;
    try {
      await traderApi.reportProjectOrderDeliveryFailure(summary.id, reason, notes || undefined);
      toast.success(t('trader.orders.failureReported'));
      setSheet(null);
      await refresh();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    }
  };

  const footer =
    summary && (next || canCancel(status)) ? (
      <View style={{ gap: theme.spacing.sm }}>
        {next ? <Button label={t(`trader.projects.actions.${next}`)} icon="checkmark-done" variant="electric" size="lg" fullWidth loading={busy} onPress={() => void onNext()} /> : null}
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {canReportFailure(status) ? (
            <Button label={t('trader.projects.actions.reportFailure')} icon="alert-circle-outline" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => setSheet('failure')} />
          ) : null}
          {canCancel(status) ? (
            <Button label={t('trader.projects.actions.CANCELLED')} icon="close-circle-outline" variant="ghost" style={{ flex: 1 }} disabled={busy} onPress={() => setSheet('cancel')} />
          ) : null}
        </View>
      </View>
    ) : undefined;

  const steps = progress(status);
  const specs = project.specifications ?? [];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()} footer={footer}>
      <Stack.Screen options={{ title: project.name || t('trader.screens.project') }} />

      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>{project.name}</Text>
          <StatusBadge kind="project" status={project.status} />
        </View>
        {summary ? <Badge label={t('trader.projects.awarded')} tone="success" icon="ribbon-outline" /> : <Text variant="caption">{t('trader.projects.noOrder')}</Text>}
        {project.description ? <Text variant="body">{project.description}</Text> : null}
        {project.city ? <InfoRow label={t('trader.projects.city')} value={project.city} /> : null}
      </Section>

      {summary ? (
        <Section title={t('trader.projects.orderTitle')} icon="receipt-outline">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Text variant="bodyStrong" style={{ flex: 1, writingDirection: 'ltr' }} selectable>{`#${summary.orderNumber}`}</Text>
            <StatusBadge kind="projectOrder" status={status} />
          </View>
          {status !== 'CANCELLED' ? (
            <Steps
              label={t('trader.orders.progress')}
              steps={(['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED'] as const).map((s, i) => ({ label: t(`trader.status.projectOrder.${s}`), state: steps[i] }))}
            />
          ) : null}
          {detail?.cancellationReason || summary.cancellationReason ? (
            <Text variant="caption" tone="danger">{t('trader.orders.cancellationReason', { reason: detail?.cancellationReason || summary.cancellationReason || '' })}</Text>
          ) : null}
          <InfoRow label={t('trader.projects.owed')} value={<Price amount={detail?.supplierView?.amountOwedToSupplier ?? detail?.supplierTotal ?? summary.total} currency={currency} />} />
          {detail?.supplierView?.amountToCollectFromCustomer ? (
            <InfoRow label={t('trader.projects.collect')} value={<Price amount={detail.supplierView.amountToCollectFromCustomer} currency={currency} tone="warning" />} />
          ) : null}
        </Section>
      ) : null}

      {lines.length ? (
        <Section title={t('trader.projects.itemsTitle')} icon="list-outline">
          {lines.map((line) => {
            const { unit, total } = linePrices(line);
            return (
              <View key={line.id} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text variant="body" numberOfLines={2}>{itemName(line.item, locale) || t('trader.common.notAvailable')}</Text>
                  <Text variant="small">{t('trader.common.qtyTimes', { count: line.quantity })}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Price amount={total} currency={currency} variant="label" />
                  <Price amount={unit} currency={currency} variant="small" tone="muted" />
                </View>
              </View>
            );
          })}
        </Section>
      ) : null}

      {detail && (address || detail.user) ? (
        <Section title={t('trader.orders.customerSection')} icon="person-outline">
          <InfoRow label={t('trader.orders.recipient')} value={customerName} strong />
          {customerPhone ? <InfoRow label={t('trader.common.phone')} value={<Text style={{ writingDirection: 'ltr' }} selectable>{customerPhone}</Text>} /> : null}
          <ContactButtons phone={customerPhone} name={customerName} />
          {address?.line ? <InfoRow label={t('trader.orders.deliveryAddress')} value={address.line} /> : null}
          {detail.notes ? <InfoRow label={t('trader.orders.customerNotes')} value={detail.notes} /> : null}
        </Section>
      ) : null}

      {specs.length || project.elevatorsCount ? (
        <Section title={t('trader.projects.specsTitle')} icon="construct-outline">
          {project.buildingsCount ? <InfoRow label={t('trader.projects.buildingsCount')} value={project.buildingsCount} /> : null}
          {project.floorsPerBuilding ? <InfoRow label={t('trader.projects.floorsPerBuilding')} value={project.floorsPerBuilding} /> : null}
          {project.elevatorsCount ? <InfoRow label={t('trader.projects.elevatorsCount')} value={project.elevatorsCount} /> : null}
          {specs.map((s) => (
            <View key={s.id} style={{ gap: 2 }}>
              <Divider />
              <Text variant="label">{t('trader.projects.elevatorN', { n: s.elevatorIndex + 1 })}</Text>
              <Text variant="small">
                {[
                  s.capacityKg ? t('trader.projects.capacityValue', { value: s.capacityKg }) : null,
                  s.speedMps ? t('trader.projects.speedValue', { value: s.speedMps }) : null,
                  s.stops ? t('trader.projects.stopsValue', { count: s.stops }) : null,
                  s.doorType,
                  s.machineType,
                  s.controlType,
                  s.cabinType,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {s.notes ? <Text variant="small">{s.notes}</Text> : null}
            </View>
          ))}
        </Section>
      ) : null}

      {summary ? (
        <PortalLink
          path={`/dashboard/project-orders/${encodeURIComponent(summary.id)}`}
          docs={[
            { key: 'invoice', label: t('trader.common.printInvoice'), load: () => traderApi.projectOrderInvoiceHtml(summary.id) },
            ...(status === 'SHIPPED' || status === 'DELIVERED'
              ? [{ key: 'note', label: t('trader.common.printDeliveryNote'), load: () => traderApi.projectOrderDeliveryNoteHtml(summary.id) }]
              : []),
          ]}
        />
      ) : null}

      <ReasonSheet
        visible={sheet === 'cancel'}
        onClose={() => setSheet(null)}
        title={t('trader.projects.confirmTitle.CANCELLED')}
        hint={t('trader.projects.confirmBody.CANCELLED')}
        notesRequired
        notesLabel={t('trader.projects.cancelReason')}
        notesPlaceholder={t('trader.projects.cancelReasonPlaceholder')}
        submitLabel={t('trader.projects.actions.CANCELLED')}
        destructive
        onSubmit={(_r, notes) => runStatus('CANCELLED', notes)}
      />
      <ReasonSheet<traderApi.ProjectFailureReason>
        visible={sheet === 'failure'}
        onClose={() => setSheet(null)}
        title={t('trader.orders.failureTitle')}
        hint={t('trader.projects.failureHint')}
        reasons={traderApi.PROJECT_FAILURE_REASONS.map((r) => ({ key: r, label: t(`trader.projects.failureReasons.${r}`) }))}
        notesRequiredFor="OTHER"
        notesLabel={t('trader.orders.failureNotes')}
        notesPlaceholder={t('trader.orders.failureNotesPlaceholder')}
        submitLabel={t('trader.orders.confirmFailure')}
        destructive
        onSubmit={reportFailure}
      />
    </Screen>
  );
}
