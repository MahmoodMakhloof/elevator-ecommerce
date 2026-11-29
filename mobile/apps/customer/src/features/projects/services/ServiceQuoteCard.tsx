import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, Divider, Price, Text, apiErrorMessage, formatDate, formatMoney, isApiError, projectsApi, toast, useI18n, useTheme } from '@montra/core';
import { ReasonSheet } from '../shared/ReasonSheet';

/**
 * Montra's quote after the inspection: lines, inspection credit, total and
 * the deposit to start. Accepting pins the revision on screen (a revised
 * quote answers 409 and we reload). Maintenance quotes add months/visits.
 */
export function ServiceQuoteCard({
  request,
  onChanged,
}: {
  request: projectsApi.ServiceRequest;
  onChanged: (r?: projectsApi.ServiceRequest) => Promise<void> | void;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const q = request.quote;
  if (!q) return null;
  const cur = projectsApi.DEFAULT_CURRENCY;
  const open = request.status === 'QUOTED';
  const expired = new Date(q.validUntil).getTime() < Date.now();

  const accept = () =>
    Alert.alert(
      t('projects.services.quote.acceptTitle'),
      t('projects.services.quote.acceptMessage', {
        total: formatMoney(q.total, cur, null, locale),
        deposit: formatMoney(q.depositAmount, cur, null, locale),
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('projects.services.quote.accept'),
          onPress: async () => {
            setBusy(true);
            try {
              const updated = await projectsApi.acceptServiceQuote(request.id, q.revision);
              toast.success(t('projects.services.quote.accepted'));
              await onChanged(updated);
            } catch (err) {
              if (isApiError(err) && err.status === 409) toast.info(t('projects.services.quote.changed'));
              else toast.error(apiErrorMessage(err, t('projects.services.actionFailed')));
              await onChanged();
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );

  const decline = async (reason: string) => {
    try {
      const updated = await projectsApi.declineServiceQuote(request.id, reason);
      setDeclineOpen(false);
      toast.success(t('projects.services.quote.declined'));
      await onChanged(updated);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.services.actionFailed')));
    }
  };

  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subheading" accessibilityRole="header">{t('projects.services.quote.title')}</Text>
        {q.lines.map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' }}>
            <Text variant="body" style={{ flex: 1 }}>{l.description}</Text>
            <Text variant="caption" style={{ writingDirection: 'ltr' }}>×{l.quantity}</Text>
            <Price amount={l.lineTotal} currency={cur} variant="label" />
          </View>
        ))}
        <Divider />
        <Row label={t('projects.services.quote.subtotal')} amount={q.subtotal} />
        {Number(q.inspectionCredit) > 0 ? <Row label={t('projects.services.quote.inspectionCredit')} amount={-Number(q.inspectionCredit)} /> : null}
        <Row label={t('projects.services.quote.total')} amount={q.total} strong />
        {Number(q.depositAmount) > 0 ? <Row label={t('projects.services.quote.deposit', { percent: Number(q.depositPercent) })} amount={q.depositAmount} /> : null}
        {q.contractMonths ? <Text variant="caption">{t('projects.services.quote.contract', { months: q.contractMonths, visits: q.visitsPerMonth ?? 1 })}</Text> : null}
        <Text variant="caption" tone={expired ? 'danger' : 'muted'}>{t('projects.services.quote.validUntil', { date: formatDate(q.validUntil, locale) })}</Text>
        {q.notes ? <Text variant="caption">{q.notes}</Text> : null}
        {open ? (
          <>
            <Button label={t('projects.services.quote.accept')} variant="electric" icon="checkmark-circle-outline" onPress={accept} loading={busy} disabled={expired} fullWidth />
            <Button label={t('projects.services.quote.decline')} variant="ghost" onPress={() => setDeclineOpen(true)} disabled={busy} fullWidth />
          </>
        ) : null}
      </View>
      <ReasonSheet
        visible={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title={t('projects.services.quote.declineTitle')}
        confirmLabel={t('projects.services.quote.decline')}
        onConfirm={decline}
      />
    </Card>
  );
}

function Row({ label, amount, strong }: { label: string; amount: projectsApi.ServiceQuote['total']; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 }}>
      <Text variant={strong ? 'bodyStrong' : 'caption'}>{label}</Text>
      <Price amount={amount} currency={projectsApi.DEFAULT_CURRENCY} variant={strong ? 'subheading' : 'label'} />
    </View>
  );
}
