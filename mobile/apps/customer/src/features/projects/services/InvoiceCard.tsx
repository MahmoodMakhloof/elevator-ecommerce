import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Price, Text, formatDate, useI18n, useTheme, projectsApi } from '@montra/core';
import { ReceiptForm } from '../shared/ReceiptForm';
import { StatusBadge } from '../shared/StatusBadge';

/**
 * One monthly maintenance invoice. Unpaid (or refused) invoices open an inline
 * receipt form; one under review can be replaced.
 */
export function InvoiceCard({
  invoice,
  onSubmit,
}: {
  invoice: projectsApi.MaintenanceInvoice;
  onSubmit: (input: { receiptUrl: string; reference: string }) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const payable = invoice.status === 'UNPAID' || invoice.status === 'RECEIPT_SUBMITTED';
  const overdue = invoice.status === 'UNPAID' && new Date(invoice.dueDate).getTime() < Date.now();
  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {t('projects.maintenance.invoiceTitle', { n: invoice.periodIndex })}
          </Text>
          <StatusBadge kind="invoice" status={invoice.status} />
        </View>
        <Text variant="caption">
          {formatDate(invoice.periodStart, locale)} – {formatDate(invoice.periodEnd, locale)}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="caption" tone={overdue ? 'danger' : 'muted'}>
            {t('projects.maintenance.due', { date: formatDate(invoice.dueDate, locale) })}
          </Text>
          <Price amount={invoice.amountDue} currency={projectsApi.DEFAULT_CURRENCY} />
        </View>
        {Number(invoice.creditApplied) > 0 ? (
          <Text variant="caption">{t('projects.maintenance.credit')}</Text>
        ) : null}
        {payable && !open ? (
          <Button
            label={invoice.status === 'RECEIPT_SUBMITTED' ? t('projects.payment.replaceReceipt') : t('projects.maintenance.payInvoice')}
            size="sm"
            variant={invoice.status === 'UNPAID' ? 'electric' : 'outline'}
            icon="receipt-outline"
            onPress={() => setOpen(true)}
          />
        ) : null}
        {payable && open ? (
          <ReceiptForm
            rejectedReason={invoice.receiptRejectedReason}
            onSubmit={async (input) => {
              await onSubmit(input);
              setOpen(false);
            }}
          />
        ) : null}
      </View>
    </Card>
  );
}
