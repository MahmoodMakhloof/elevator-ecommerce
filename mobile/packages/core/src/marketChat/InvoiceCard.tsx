/**
 * The chat invoice on mobile (customer app and business app share it).
 * Customer: lines, totals, pay through Montra (wallet, or a transfer receipt), confirm receipt, dispute.
 * Trader: his own price only, withdraw while unpaid, ship once Montra confirmed; «InvoiceComposer» sends a new one.
 * The customer always pays Montra (never the trader) and Montra confirms the payment.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { compressImage, pickImages } from '../media';
import { uploadReceipt } from '../api/projects';
import { formatDate, formatMoney } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Loading } from '../ui/Loading';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { useTheme } from '../ui/theme';
import {
  invoiceConfirmReceipt, invoiceDispute, invoiceGet, invoiceIssue, invoicePayWallet, invoiceReceipt, invoiceShip, invoiceWithdraw,
  type CustomerInvoice, type TraderInvoice,
} from './api';

type Mode = 'none' | 'pay' | 'dispute' | 'ship';

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <View style={styles.rowBetween}>
      <Text variant={strong ? 'bodyStrong' : 'small'} tone={strong ? undefined : 'muted'}>
        {k}
      </Text>
      <Text variant={strong ? 'bodyStrong' : 'small'}>{v}</Text>
    </View>
  );
}

function useAction(onDone: () => Promise<void>, failed: string) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await onDone();
    } catch (e) {
      toast.error((e as { message?: string })?.message || failed);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export function InvoiceCard({ invoiceId, refreshKey, side }: { invoiceId: string; refreshKey: number; side: 'CUSTOMER' | 'TRADER' }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const [inv, setInv] = useState<(CustomerInvoice & TraderInvoice) | null>(null);
  const [mode, setMode] = useState<Mode>('none');
  const [address, setAddress] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');

  const reload = async () => {
    setInv(await invoiceGet<CustomerInvoice & TraderInvoice>(invoiceId));
    setMode('none');
  };
  useEffect(() => {
    let live = true;
    invoiceGet<CustomerInvoice & TraderInvoice>(invoiceId)
      .then((v) => live && setInv(v))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [invoiceId, refreshKey]);
  const { busy, run } = useAction(reload, t('common.chat.invoice.failed'));

  if (!inv) return <Loading />;
  const money = (n: number) => formatMoney(n, inv.currency, null, locale);
  const customer = side === 'CUSTOMER';
  const needsAddress = inv.fulfilment === 'DELIVERY';
  const statusKey = !customer && inv.awaitingMontra ? 'AWAITING_MONTRA' : inv.status;

  const sendReceipt = async () => {
    if (needsAddress && !address.trim()) return void toast.error(t('common.chat.invoice.needAddress'));
    const res = await pickImages(1);
    if (res.status !== 'picked') return;
    await run(async () => {
      const file = await compressImage(res.images[0], 'document');
      const { url } = await uploadReceipt(file);
      await invoiceReceipt(inv.id, url, address.trim() || undefined);
      toast.success(t('common.chat.invoice.receiptSent'));
    });
  };

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.borderStrong }]}>
      <View style={styles.rowBetween}>
        <Text variant="bodyStrong">
          {inv.revises ? t('common.chat.invoice.revised') : t('common.chat.invoice.title')} {inv.reference}
        </Text>
        <Text variant="small" tone="muted">
          {t(`common.chat.invoice.status.${statusKey}`)}
        </Text>
      </View>
      {inv.lines.map((l, i) => (
        <Row key={i} k={`${l.name} × ${l.qty}`} v={money(l.total)} />
      ))}
      <View style={[styles.divider, { backgroundColor: c.border }]} />
      <Row k={t('common.chat.invoice.goods')} v={money(inv.goodsSubtotal)} />
      {inv.deliveryFee > 0 ? <Row k={t('common.chat.invoice.delivery')} v={money(inv.deliveryFee)} /> : null}
      {customer && inv.serviceFee > 0 ? <Row k={t('common.chat.invoice.fee')} v={money(inv.serviceFee)} /> : null}
      <Row k={customer ? t('common.chat.invoice.total') : t('common.chat.invoice.yourTotal')} v={money(inv.total)} strong />
      <Text variant="small" tone="muted">
        {inv.fulfilment === 'PICKUP' ? t('common.chat.invoice.pickup') : t('common.chat.invoice.delivery')}
        {inv.deliveryDays !== null ? ` · ${t('common.chat.invoice.days', { n: inv.deliveryDays })}` : ''}
        {inv.status === 'OPEN' ? ` · ${t('common.chat.invoice.validUntil', { date: formatDate(inv.validUntil, locale) })}` : ''}
      </Text>
      {inv.terms ? <Text variant="small" tone="muted">{inv.terms}</Text> : null}
      {customer && inv.paymentRejectedReason ? <Text variant="small" tone="danger">{t('common.chat.invoice.rejected', { reason: inv.paymentRejectedReason })}</Text> : null}
      {customer && inv.status === 'AWAITING_CONFIRMATION' ? <Text variant="small" tone="muted">{t('common.chat.invoice.receiptSent')}</Text> : null}
      {!customer && inv.awaitingMontra ? <Text variant="small">{t('common.chat.invoice.awaiting')}</Text> : null}
      {!customer && inv.status === 'PAID' ? <Text variant="small">{t('common.chat.invoice.paidNote')}</Text> : null}
      {!customer && inv.deliveryAddress ? <Text variant="small">{`${t('common.chat.invoice.address')}: ${inv.deliveryAddress}`}</Text> : null}
      {inv.status === 'SHIPPED' && inv.autoReceiptAt ? <Text variant="small" tone="muted">{t('common.chat.invoice.autoRecv', { date: formatDate(inv.autoReceiptAt, locale) })}</Text> : null}
      {!customer && inv.status === 'RECEIVED' && inv.releaseAt ? <Text variant="small" tone="muted">{t('common.chat.invoice.releaseAt', { date: formatDate(inv.releaseAt, locale) })}</Text> : null}
      {!customer && inv.status === 'DISPUTED' ? <Text variant="small" tone="danger">{t('common.chat.invoice.disputeOpen')}</Text> : null}
      {!customer && (inv.status === 'RELEASED' || inv.status === 'SPLIT') ? <Text variant="bodyStrong">{t('common.chat.invoice.netToYou', { amount: money(inv.netToTrader) })}</Text> : null}

      {mode === 'none' ? (
        <View style={styles.actions}>
          {customer && inv.can.pay ? <Button label={t('common.chat.invoice.pay')} onPress={() => setMode('pay')} /> : null}
          {customer && inv.can.confirmReceipt ? <Button label={t('common.chat.invoice.confirmRecv')} loading={busy} onPress={() => void run(() => invoiceConfirmReceipt(inv.id))} /> : null}
          {customer && inv.can.dispute ? <Button label={t('common.chat.invoice.dispute')} variant="outline" onPress={() => setMode('dispute')} /> : null}
          {!customer && inv.can.ship ? <Button label={t('common.chat.invoice.ship')} onPress={() => setMode('ship')} /> : null}
          {!customer && inv.can.withdraw ? <Button label={t('common.chat.invoice.withdraw')} variant="outline" loading={busy} onPress={() => void run(() => invoiceWithdraw(inv.id))} /> : null}
        </View>
      ) : null}

      {mode === 'pay' ? (
        <View style={styles.form}>
          <Text variant="small" tone="muted">{t('common.chat.invoice.payNote')}</Text>
          {needsAddress ? <Input label={t('common.chat.invoice.address')} placeholder={t('common.chat.invoice.addressPh')} value={address} onChangeText={setAddress} multiline maxLength={400} /> : null}
          <Button
            label={t('common.chat.invoice.wallet', { balance: money(inv.payment?.walletBalance ?? 0) })}
            disabled={!inv.payment?.walletOk}
            loading={busy}
            onPress={() => {
              if (needsAddress && !address.trim()) return void toast.error(t('common.chat.invoice.needAddress'));
              void run(() => invoicePayWallet(inv.id, address.trim() || undefined));
            }}
          />
          {inv.payment && !inv.payment.walletOk ? <Text variant="small" tone="muted">{t('common.chat.invoice.walletLow')}</Text> : null}
          <Text variant="bodyStrong">{t('common.chat.invoice.transfer')}</Text>
          {inv.payment?.bankDetails
            ? Object.entries(inv.payment.bankDetails)
                .filter(([k, v]) => !!v && k !== 'instapayLink' && k !== 'notes')
                .map(([k, v]) => <Row key={k} k={k} v={String(v)} />)
            : null}
          <Button label={t('common.chat.invoice.pickReceipt')} variant="outline" loading={busy} onPress={() => void sendReceipt()} />
          <Button label={t('common.chat.invoice.back')} variant="ghost" onPress={() => setMode('none')} />
        </View>
      ) : null}

      {mode === 'dispute' ? (
        <View style={styles.form}>
          <Input label={t('common.chat.invoice.disputeReason')} value={reason} onChangeText={setReason} multiline maxLength={1000} />
          <Button label={t('common.chat.invoice.disputeSend')} disabled={reason.trim().length < 3} loading={busy} onPress={() => void run(() => invoiceDispute(inv.id, reason.trim()))} />
          <Button label={t('common.chat.invoice.back')} variant="ghost" onPress={() => setMode('none')} />
        </View>
      ) : null}

      {mode === 'ship' ? (
        <View style={styles.form}>
          <Input label={t('common.chat.invoice.shipNote')} value={note} onChangeText={setNote} multiline maxLength={400} />
          <Button label={t('common.chat.invoice.shipConfirm')} loading={busy} onPress={() => void run(() => invoiceShip(inv.id, { note: note.trim() || undefined }))} />
          <Button label={t('common.chat.invoice.back')} variant="ghost" onPress={() => setMode('none')} />
        </View>
      ) : null}
    </View>
  );
}

interface Draft {
  name: string;
  qty: string;
  unitPrice: string;
}

/** Trader: compose and send an invoice in the thread. */
export function InvoiceComposer({ threadId }: { threadId: string }) {
  const theme = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Draft[]>([{ name: '', qty: '1', unitPrice: '' }]);
  const [deliveryFee, setDeliveryFee] = useState('');
  const [days, setDays] = useState('');
  const [validDays, setValidDays] = useState('3');
  const [terms, setTerms] = useState('');
  const [busy, setBusy] = useState(false);

  const parsed = lines
    .map((l) => ({ name: l.name.trim(), qty: Number(l.qty), unitPrice: Number(l.unitPrice) }))
    .filter((l) => l.name && l.qty > 0 && l.unitPrice > 0);
  const set = (i: number, patch: Partial<Draft>) => setLines((cur) => cur.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    if (parsed.length === 0) return void toast.error(t('common.chat.invoice.badLines'));
    setBusy(true);
    try {
      await invoiceIssue(threadId, {
        lines: parsed,
        deliveryFee: Number(deliveryFee) || undefined,
        deliveryDays: days ? Number(days) : undefined,
        validDays: Number(validDays) || undefined,
        terms: terms.trim() || undefined,
      });
      setOpen(false);
      setLines([{ name: '', qty: '1', unitPrice: '' }]);
      setDeliveryFee('');
      setTerms('');
    } catch (e) {
      toast.error((e as { message?: string })?.message || t('common.chat.invoice.failed'));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <Button label={t('common.chat.invoice.send')} icon="document-text-outline" variant="outline" onPress={() => setOpen(true)} />;
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong }]}>
      <Text variant="small" tone="muted">{t('common.chat.invoice.composerNote')}</Text>
      {lines.map((l, i) => (
        <View key={i} style={styles.form}>
          <Input label={t('common.chat.invoice.item')} value={l.name} onChangeText={(v) => set(i, { name: v })} maxLength={160} />
          <View style={styles.pair}>
            <Input containerStyle={styles.half} label={t('common.chat.invoice.qty')} value={l.qty} onChangeText={(v) => set(i, { qty: v })} keyboardType="decimal-pad" ltr />
            <Input containerStyle={styles.half} label={t('common.chat.invoice.price')} value={l.unitPrice} onChangeText={(v) => set(i, { unitPrice: v })} keyboardType="decimal-pad" ltr />
          </View>
        </View>
      ))}
      <Button label={t('common.chat.invoice.addLine')} variant="ghost" onPress={() => setLines((c) => [...c, { name: '', qty: '1', unitPrice: '' }].slice(0, 30))} />
      <View style={styles.pair}>
        <Input containerStyle={styles.half} label={t('common.chat.invoice.deliveryFee')} value={deliveryFee} onChangeText={setDeliveryFee} keyboardType="decimal-pad" ltr />
        <Input containerStyle={styles.half} label={t('common.chat.invoice.daysField')} value={days} onChangeText={setDays} keyboardType="number-pad" ltr />
      </View>
      <Input label={t('common.chat.invoice.validDays')} value={validDays} onChangeText={setValidDays} keyboardType="number-pad" ltr />
      <Input label={t('common.chat.invoice.terms')} value={terms} onChangeText={setTerms} multiline maxLength={600} />
      <Button label={t('common.chat.invoice.sendInvoice')} loading={busy} disabled={parsed.length === 0} onPress={() => void submit()} />
      <Button label={t('common.chat.invoice.back')} variant="ghost" onPress={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 12, padding: 16, gap: 8, alignSelf: 'stretch' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  divider: { height: 1 },
  actions: { gap: 8, marginTop: 8 },
  form: { gap: 8, marginTop: 8 },
  pair: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
});
