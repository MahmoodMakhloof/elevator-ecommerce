/**
 * OWNER: agent "business-factory-shared" — One dues invoice: totals and the orders in it.
 * Params: `id`. Supplier-safe payload (no selling prices or margin), see
 * CommissionInvoiceService.toTraderInvoiceDetail. «تنزيل الفاتورة PDF» fetches the same PDF as the
 * portal (GET /trader/commissions/invoices/:id/pdf) and hands it to expo-print, whose system sheet
 * saves it as a file or shares it (no file-system module needed); the portal link stays as a fallback.
 * «سدّد المستحقات» (PayDuesCard): receipt for finance, or settle from held money.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Print from 'expo-print';
import * as WebBrowser from 'expo-web-browser';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  config,
  cabinApi,
  Divider,
  ErrorState,
  formatDate,
  Loading,
  Screen,
  SectionHeader,
  Text,
  toast,
  useApi,
  useI18n,
} from '@montra/core';
import { InfoRow } from '../../../src/features/shared/InfoRow';
import { INVOICE_TONES, isOverdue } from '../../../src/features/shared/InvoiceRow';
import { usePlatformMoney } from '../../../src/features/shared/money';
import { PaymentDetailsCard } from '../../../src/features/shared/PaymentDetailsCard';
import { PayDuesCard } from '../../../src/features/shared/PayDuesCard';

export default function InvoiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const money = usePlatformMoney();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => cabinApi.getInvoice(String(id), signal), [id], {
    enabled: !!id,
  });

  const [downloading, setDownloading] = useState(false);
  const downloadPdf = async () => {
    if (!data || downloading) return;
    setDownloading(true);
    try {
      const uri = await cabinApi.invoicePdfDataUri(data.id);
      await Print.printAsync({ uri });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.invoices.pdfFailed')));
    } finally {
      setDownloading(false);
    }
  };

  const title = data ? t('shared.invoices.number', { number: data.number || data.invoiceNumber }) : t('shared.screens.invoice');

  return (
    <Screen scroll={!!data} refreshing={refreshing} onRefresh={refresh} padded={!!data}>
      <Stack.Screen options={{ title }} />
      {loading ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <>
          <Card style={styles.card}>
            <View style={styles.head}>
              <Text variant="heading" style={styles.flex}>
                {title}
              </Text>
              <Badge label={t(`shared.invoices.status.${data.status}`)} tone={INVOICE_TONES[data.status] ?? 'neutral'} />
            </View>
            <InfoRow label={t('shared.invoices.total')} value={money(data.amount)} ltr />
            {data.periodStart && data.periodEnd ? (
              <InfoRow label={t('shared.invoices.period')} value={`${formatDate(data.periodStart, locale)} – ${formatDate(data.periodEnd, locale)}`} />
            ) : null}
            {data.issuedAt ? <InfoRow label={t('shared.invoices.issuedAt')} value={formatDate(data.issuedAt, locale)} /> : null}
            {data.dueDate ? (
              <InfoRow label={t('shared.invoices.dueLabel')} value={formatDate(data.dueDate, locale)} />
            ) : null}
            {data.paidAt ? <InfoRow label={t('shared.invoices.paidAt')} value={formatDate(data.paidAt, locale)} /> : null}
            {isOverdue(data.status, data.dueDate) ? (
              <Text variant="bodyStrong" tone="danger">
                {t('shared.invoices.overdue')}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Button
                label={t('shared.invoices.downloadPdf')}
                icon="document-text-outline"
                variant="outline"
                size="sm"
                loading={downloading}
                onPress={() => void downloadPdf()}
                accessibilityHint={t('shared.invoices.downloadPdfHint')}
              />
              <Button
                label={t('shared.invoices.openInPortal')}
                icon="open-outline"
                variant="ghost"
                size="sm"
                onPress={() => void WebBrowser.openBrowserAsync(`${config.traderWebUrl}/dashboard/balance`).catch(() => undefined)}
              />
            </View>
          </Card>

          <Card style={styles.card}>
            <SectionHeader title={t('shared.invoices.lines')} />
            {data.lines.length === 0 ? (
              <Text variant="caption">{t('shared.invoices.noLines')}</Text>
            ) : (
              data.lines.map((line, i) => (
                <View key={`${line.orderNumber ?? 'line'}-${i}`} style={styles.line}>
                  {i > 0 ? <Divider /> : null}
                  <View style={styles.head}>
                    <Text variant="bodyStrong" style={styles.flex}>
                      {t('shared.invoices.lineOrder', { number: line.orderNumber ?? '—' })}
                    </Text>
                    <Badge label={t(`shared.invoices.lineStatus.${line.status}`)} />
                  </View>
                  <Text variant="caption">{t('shared.invoices.lineOwed', { amount: money(line.amountOwedToSupplier) })}</Text>
                  <Text variant="bodyStrong" tone="warning">
                    {t('shared.invoices.lineDues', { amount: money(line.duesAmount) })}
                  </Text>
                  {line.deliveredAt ? (
                    <Text variant="small">{t('shared.invoices.lineDelivered', { date: formatDate(line.deliveredAt, locale) })}</Text>
                  ) : null}
                </View>
              ))
            )}
          </Card>

          {data.status === 'ISSUED' || data.status === 'OVERDUE' ? (
            <>
              <PayDuesCard invoiceId={data.id} onPaid={() => void refresh()} />
              <PaymentDetailsCard />
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  line: { gap: 4, paddingVertical: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
