/**
 * «فواتير مونترا» on mobile (customer app and business app share it): the invoices Montra issued to me
 * (used-listing featuring, maintenance-contract and instant-job commission). List with what I owe, and a detail
 * with the bank / InstaPay details, «ادفع من المحفظة», the transfer receipt upload and the status.
 * Only the invoice amount is shown: no rates, no margin. Money behaviour is the server's (wallet debit and
 * receipt confirmation are the same endpoints the web page uses).
 */
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { apiErrorMessage } from '../api/http';
import { uploadReceipt } from '../api/projects';
import { formatDate, formatMoney } from '../format';
import { useApi } from '../hooks/useApi';
import { usePolling } from '../hooks/usePolling';
import { useI18n } from '../i18n/I18nProvider';
import { compressImage, pickImages } from '../media';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { CopyButton } from '../ui/CopyButton';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { ListItem } from '../ui/ListItem';
import { Loading } from '../ui/Loading';
import { Screen } from '../ui/Screen';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { useTheme } from '../ui/theme';
import { chargeCancel, chargePayWallet, chargeReceipt, chargesList, type Charge } from './api';

const KNOWN_KINDS = ['USED_FEATURED', 'CONTRACT_COMMISSION', 'JOB_COMMISSION'];
const KNOWN_STATUS = ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'CANCELLED', 'VOID'];
const COPYABLE = new Set(['accountNumber', 'iban', 'instapay']);
const BANK_ORDER = ['bankName', 'accountName', 'accountNumber', 'iban', 'instapay'];

function statusTone(s: string): BadgeTone {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'RECEIPT_SUBMITTED') return 'warning';
  if (s === 'PENDING') return 'primary';
  return 'neutral';
}

function useLabels() {
  const { t } = useI18n();
  return {
    kind: (k: string) => (KNOWN_KINDS.includes(k) ? t(`common.charges.kind.${k}`) : k),
    status: (s: string) => (KNOWN_STATUS.includes(s) ? t(`common.charges.status.${s}`) : s),
  };
}

/** «فواتير مونترا»: what I owe, then every invoice. */
export function ChargesListScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const labels = useLabels();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => chargesList(signal), []);
  usePolling(refresh, 30_000, !!data);

  if (loading && !data) return <Loading />;
  if (error || !data) {
    return (
      <Screen>
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  const owed = data.open.length ? data.open.map((o) => formatMoney(o.total, o.currency, null, locale)).join(' + ') : t('common.charges.nothingOwed');
  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Text variant="small" tone="muted">
        {t('common.charges.intro')}
      </Text>
      <Card>
        <Text variant="small" tone="muted">
          {t('common.charges.owed')}
        </Text>
        <Text variant="title">{owed}</Text>
        <Text variant="small" tone="muted">
          {t('common.charges.walletBalance', { amount: formatMoney(data.walletBalance, data.methods.walletCurrency, null, locale) })}
        </Text>
      </Card>
      {data.items.length === 0 ? (
        <EmptyState icon="receipt-outline" title={t('common.charges.empty')} message={t('common.charges.emptyHint')} />
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {data.items.map((c) => (
            <ListItem
              key={c.id}
              title={`${labels.kind(c.kind)} · ${formatMoney(c.amount, c.currency, null, locale)}`}
              subtitle={`${c.referenceCode} · ${formatDate(c.createdAt, locale)}${c.overdue ? ` · ${t('common.charges.overdue')}` : ''}`}
              leading="receipt-outline"
              trailing={<Badge label={labels.status(c.status)} tone={statusTone(c.status)} size="sm" />}
              onPress={() => onOpen(c.id)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

/** One invoice: status, bank / InstaPay details, wallet payment, receipt upload. */
export function ChargeDetailScreen({ id, onClosed }: { id: string; onClosed?: () => void }) {
  const { t, locale } = useI18n();
  const labels = useLabels();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => chargesList(signal), [id]);
  const [busy, setBusy] = useState<string | null>(null);
  usePolling(refresh, 20_000, !!data);

  if (loading && !data) return <Loading />;
  if (error || !data) {
    return (
      <Screen>
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  const c: Charge | undefined = data.items.find((x) => x.id === id);
  if (!c) {
    return (
      <Screen>
        <EmptyState icon="receipt-outline" title={t('common.charges.notFound')} />
      </Screen>
    );
  }
  const money = (n: number) => formatMoney(n, c.currency, null, locale);
  const open = c.status === 'PENDING' || c.status === 'RECEIPT_SUBMITTED';
  const bank = data.bankDetails ?? {};
  const bankRows = BANK_ORDER.filter((k) => !!bank[k]).map((k) => [k, String(bank[k])] as const);
  const notes = typeof bank.notes === 'string' ? bank.notes : '';
  const instapayLink = typeof bank.instapayLink === 'string' ? bank.instapayLink : '';
  const walletOk = c.status === 'PENDING' && c.currency === data.methods.walletCurrency && data.methods.wallet;

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string, after?: () => void) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      await refresh();
      after?.();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('common.charges.failed')));
      void refresh();
    } finally {
      setBusy(null);
    }
  };

  const pickReceipt = async () => {
    const res = await pickImages(1);
    if (res.status !== 'picked') return;
    await run('receipt', async () => {
      const file = await compressImage(res.images[0], 'document');
      const { url } = await uploadReceipt(file);
      await chargeReceipt(c.id, url);
    }, t('common.charges.receiptSent'));
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <View style={styles.between}>
          <Text variant="bodyStrong">{labels.kind(c.kind)}</Text>
          <Badge label={labels.status(c.status)} tone={statusTone(c.status)} />
        </View>
        <Text variant="title">{money(c.amount)}</Text>
        <Text variant="small" tone="muted">
          {c.description}
        </Text>
        <Text variant="small" tone="muted">
          {`${c.referenceCode} · ${formatDate(c.createdAt, locale)}`}
        </Text>
        {c.dueAt && open ? (
          <Text variant="small" tone={c.overdue ? 'danger' : 'muted'}>
            {t(c.overdue ? 'common.charges.overdueOn' : 'common.charges.dueOn', { date: formatDate(c.dueAt, locale) })}
          </Text>
        ) : null}
        {c.status === 'RECEIPT_SUBMITTED' ? <Text variant="small">{t('common.charges.awaitingConfirm')}</Text> : null}
        {c.status === 'CONFIRMED' ? <Text variant="small">{t('common.charges.paidNote')}</Text> : null}
        {c.rejectionReason && c.status === 'PENDING' ? (
          <Text variant="small" tone="danger">
            {t('common.charges.rejected', { reason: c.rejectionReason })}
          </Text>
        ) : null}
      </Card>

      {open ? (
        <>
          {walletOk ? (
            <Card>
              <Text variant="bodyStrong">{t('common.charges.walletTitle')}</Text>
              <Text variant="small" tone="muted">
                {t('common.charges.walletBalance', { amount: formatMoney(data.walletBalance, data.methods.walletCurrency, null, locale) })}
              </Text>
              <Button
                label={t('common.charges.payWallet')}
                variant="electric"
                loading={busy === 'wallet'}
                disabled={!!busy || data.walletBalance + 1e-9 < c.amount}
                onPress={() => void run('wallet', () => chargePayWallet(c.id), t('common.charges.paidWallet'))}
              />
              {data.walletBalance + 1e-9 < c.amount ? (
                <Text variant="small" tone="muted">
                  {t('common.charges.walletLow')}
                </Text>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <Text variant="bodyStrong">{t('common.charges.transferTitle')}</Text>
            {c.status === 'PENDING' ? (
              <>
                <Text variant="small" tone="muted">
                  {t('common.charges.transferHint')}
                </Text>
                {bankRows.map(([k, v]) => (
                  <View key={k} style={styles.between}>
                    <View style={styles.flex}>
                      <Text variant="small" tone="muted">
                        {t(`common.charges.bank.${k}`)}
                      </Text>
                      <Text variant="body" style={k === 'accountName' ? undefined : styles.ltr}>
                        {v}
                      </Text>
                    </View>
                    {COPYABLE.has(k) ? <CopyButton value={v} label={t(`common.charges.bank.${k}`)} /> : null}
                  </View>
                ))}
                {instapayLink ? <Button label={t('common.charges.instapayOpen')} variant="outline" onPress={() => void Linking.openURL(instapayLink).catch(() => undefined)} /> : null}
                {notes ? (
                  <Text variant="small" tone="muted">
                    {notes}
                  </Text>
                ) : null}
                <Text variant="small">{t('common.charges.writeReference', { ref: c.referenceCode })}</Text>
              </>
            ) : null}
            <Button
              label={c.hasReceipt ? t('common.charges.replaceReceipt') : t('common.charges.uploadReceipt')}
              variant="outline"
              icon="camera-outline"
              loading={busy === 'receipt'}
              disabled={!!busy}
              onPress={() => void pickReceipt()}
            />
          </Card>

          {c.canCancel ? (
            <Button
              label={t('common.charges.cancel')}
              variant="ghost"
              loading={busy === 'cancel'}
              disabled={!!busy}
              onPress={() => void run('cancel', () => chargeCancel(c.id), undefined, onClosed)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
});
