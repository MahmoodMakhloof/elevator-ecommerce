/**
 * OWNER: agent "customer-store" — Native invoice (web /orders/[id]/invoice → /invoice/[id]).
 * Params: `id` = invoice id, or the order id with `order=1` (the order payload carries no
 * invoice id, so it is looked up in GET /invoices: the CLIENT invoice first, like the web).
 *
 * Data: GET /invoices/public/:id → { invoice, html } (owner only). The screen renders the
 * invoice fields natively; «مشاركة أو حفظ PDF» prints the same server-rendered A4 document
 * the web shows (letterhead included) to a PDF with expo-print and opens the share sheet
 * (save to Files, WhatsApp…). The web viewer stays as a secondary link.
 * Hero (premium ق١): the total due. One primary action: the PDF.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  elevation,
  formatDate,
  formatMoney,
  Price,
  Screen,
  SectionHeader,
  SkeletonBox,
  storeApi,
  Text,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
  type BadgeTone,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { openWebPage } from '../../../src/features/account/links';
import { invoicePaymentLabel } from '../../../src/features/store/invoice/paymentLabel';

const STATUS_TONE: Record<string, BadgeTone> = {
  PAID: 'success',
  ISSUED: 'warning',
  PENDING: 'warning',
  OVERDUE: 'danger',
  CANCELLED: 'danger',
  DRAFT: 'neutral',
};
const KNOWN_STATUS = new Set(Object.keys(STATUS_TONE));

type Loaded = { kind: 'doc'; doc: storeApi.InvoiceDocument } | { kind: 'missing' };

export default function ShopInvoiceScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const params = useLocalSearchParams<{ id: string; order?: string }>();
  const rawId = String(params.id ?? '');
  const byOrder = params.order === '1';
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload } = useApi<Loaded>(
    async (signal) => {
      const invoiceId = byOrder ? await storeApi.orderInvoiceId(rawId, signal) : rawId;
      if (!invoiceId) return { kind: 'missing' };
      return { kind: 'doc', doc: await storeApi.invoiceDocument(invoiceId, signal) };
    },
    [rawId, byOrder, signedIn],
    { enabled: signedIn && !!rawId },
  );
  const [sharing, setSharing] = useState(false);

  const webPath = data?.kind === 'doc' ? `/invoice/${encodeURIComponent(data.doc.invoice.id)}` : `/orders/${encodeURIComponent(rawId)}/invoice`;
  const webLink = <Button label={t('store.invoice.openWeb')} variant="ghost" icon="open-outline" onPress={() => void openWebPage(webPath)} fullWidth />;
  const header = <Stack.Screen options={{ title: t('store.screens.invoice') }} />;

  if (!signedIn) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen>
        {header}
        <View accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')} style={styles.skeleton}>
          <SkeletonBox height={148} />
          <SkeletonBox height={20} width="40%" />
          <SkeletonBox height={120} />
          <SkeletonBox height={20} width="40%" />
          <SkeletonBox height={176} />
        </View>
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  if (data.kind === 'missing') {
    return (
      <Screen>
        {header}
        <EmptyState icon="receipt-outline" title={t('store.invoice.notIssued')} message={t('store.invoice.notIssuedHint')} action={{ label: t('common.retry'), onPress: reload, variant: 'outline' }} />
        {webLink}
      </Screen>
    );
  }

  const { invoice, html } = data.doc;
  const currency = invoice.order?.currency || storeApi.STORE_CURRENCY;
  const isShipping = invoice.invoiceType === 'SHIPPING';
  const status = String(invoice.status || '').toUpperCase();
  const lines = storeApi.invoiceLines(invoice.items);
  const totals = storeApi.displayInvoiceTotals(invoice.total, invoice.vatAmount);
  const orderNumber = invoice.order?.orderNumber ?? invoice.subOrder?.order?.orderNumber ?? null;
  const customer = invoice.order?.user ?? invoice.user ?? null;
  const name = invoice.clientName || customer?.name || null;
  const phone = invoice.clientPhone || customer?.phone || null;
  const email = customer?.email || null;
  const payment = invoicePaymentLabel(invoice, t);
  const issuedAt = invoice.issuedAt || invoice.createdAt;
  const title = isShipping ? t('store.invoice.shippingTitle') : t('store.invoice.title');

  const sharePdf = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: invoice.invoiceNumber });
      } else {
        await Print.printAsync({ uri });
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.invoice.pdfFailed')));
    } finally {
      setSharing(false);
    }
  };

  const row = (label: string, value: string | null, ltr = false) =>
    value ? (
      <View style={styles.row} key={label}>
        <Text variant="small" tone="muted">
          {label}
        </Text>
        <Text variant="body" style={[styles.value, ltr ? styles.ltr : null]} tabular={ltr} numberOfLines={3}>
          {value}
        </Text>
      </View>
    ) : null;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      {header}

      {/* Hero: the amount due (raised shadow-2 surface, radius 20; premium ق١/ق٢). */}
      <View style={[styles.hero, { backgroundColor: c.card, borderRadius: theme.radius.xl }, elevation(2)]}>
        <View style={styles.row}>
          <Text variant="small" tone="muted">
            {title}
          </Text>
          {KNOWN_STATUS.has(status) ? <Badge label={t(`store.invoice.status.${status}`)} tone={STATUS_TONE[status]} /> : null}
        </View>
        <Text variant="bodyStrong" tabular style={styles.ltr} accessibilityLabel={`${t('store.invoice.number')} ${invoice.invoiceNumber}`}>
          {invoice.invoiceNumber}
        </Text>
        <Price amount={totals.total} currency={currency} decimals={0} style={styles.heroPrice} currencyStyle={styles.heroCurrency} accessibilityLabel={t('store.invoice.totalDue')} />
        <Text variant="small" tone="muted">
          {isShipping && status === 'ISSUED' ? t('store.invoice.courierHint') : t('store.invoice.vatIncluded')}
        </Text>
      </View>

      <SectionHeader title={t('store.invoice.details')} />
      <Card style={styles.card}>
        {row(t('store.invoice.order'), orderNumber, true)}
        {row(t('store.invoice.issued'), issuedAt ? formatDate(issuedAt, locale) : null)}
        {row(t('store.invoice.payment'), payment)}
        {row(t('store.invoice.paidOn'), invoice.paidAt ? formatDate(invoice.paidAt, locale) : null)}
      </Card>

      {name || phone || email || invoice.clientAddress ? (
        <>
          <SectionHeader title={t('store.invoice.billTo')} />
          <Card style={styles.card}>
            {row(t('store.invoice.name'), name)}
            {row(t('store.invoice.phone'), phone, true)}
            {row(t('store.invoice.email'), email, true)}
            {row(t('store.invoice.address'), invoice.clientAddress)}
          </Card>
        </>
      ) : null}

      <SectionHeader title={t('store.invoice.lines')} />
      <Card style={styles.card}>
        {lines.length === 0 ? (
          <Text variant="small" tone="muted">
            {t('store.invoice.noLines')}
          </Text>
        ) : (
          lines.map((l, i) => (
            <View key={`${i}-${l.name}`} style={styles.lineWrap}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.line}>
                <View style={styles.flex}>
                  <Text variant="label" numberOfLines={2}>
                    {l.name}
                  </Text>
                  <Text variant="small" tone="muted" tabular style={styles.ltrStart}>
                    {t('store.invoice.lineQty', { qty: l.quantity, price: formatMoney(l.unitPrice, currency, 0, locale) })}
                  </Text>
                </View>
                <Price amount={l.lineTotal} currency={currency} decimals={0} variant="bodyStrong" />
              </View>
            </View>
          ))
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.row}>
          <Text variant="body">{t('store.invoice.beforeVat')}</Text>
          <Price amount={totals.subtotal} currency={currency} decimals={0} variant="body" />
        </View>
        <View style={styles.row}>
          <Text variant="body">{t('store.invoice.vat', { pct: invoice.vatPercentage })}</Text>
          <Price amount={totals.vatAmount} currency={currency} decimals={0} variant="body" />
        </View>
        <Divider />
        <View style={styles.row}>
          <Text variant="bodyStrong">{t('store.invoice.totalDue')}</Text>
          <Price amount={totals.total} currency={currency} decimals={0} variant="bodyStrong" />
        </View>
      </Card>

      {invoice.notes ? (
        <Card style={styles.card}>
          <Text variant="label">{t('store.invoice.notes')}</Text>
          <Text variant="body">{invoice.notes}</Text>
        </Card>
      ) : null}

      <View style={styles.actions}>
        <Button label={t('store.invoice.sharePdf')} icon="share-outline" loading={sharing} onPress={() => void sharePdf()} fullWidth />
        {webLink}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: 12 },
  hero: { padding: 20, gap: 8 },
  heroPrice: { fontSize: 28, lineHeight: 38, fontWeight: '700', alignSelf: 'flex-start' },
  heroCurrency: { fontSize: 13 },
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1 },
  ltr: { writingDirection: 'ltr' },
  ltrStart: { writingDirection: 'ltr', alignSelf: 'flex-start' },
  lineWrap: { gap: 12 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  flex: { flex: 1, gap: 4 },
  actions: { gap: 8, marginTop: 8 },
});
