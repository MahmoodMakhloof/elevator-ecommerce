/**
 * OWNER: agent "TENDERS". Shared tender pieces (same file in the customer and
 * business apps, each reading its own `tenders.*` catalog): status badge,
 * service chips, private file list, any-format attachments picker, fee panel
 * (wallet, or bank transfer + receipt).
 */
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import {
  Badge,
  Button,
  Card,
  Chip,
  Loading,
  CopyButton,
  Text,
  apiErrorMessage,
  compressImage,
  formatMoney,
  listSeparator,
  localizedName,
  pickDocuments,
  pickImages,
  servicesApi,
  tendersApi,
  toast,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';

type Tone = 'neutral' | 'primary' | 'electric' | 'success' | 'warning' | 'danger';

const STATUS_TONE: Record<tendersApi.TenderStatus, Tone> = {
  DRAFT: 'neutral',
  PENDING_PAYMENT: 'warning',
  OPEN: 'success',
  CLOSED: 'primary',
  AWARDED: 'electric',
  CANCELLED: 'neutral',
  EXPIRED_NO_BIDS: 'neutral',
};

export function TenderStatusBadge({ status }: { status: tendersApi.TenderStatus }) {
  const { t } = useI18n();
  return <Badge label={t(`tenders.status.${status}`)} tone={STATUS_TONE[status]} />;
}

/**
 * Label for a tender service: the category's name (GET /service-categories, every
 * country), else the fixed labels for SUPPLY / OTHER / legacy values, else the slug.
 */
export function useServiceLabel(): (s: tendersApi.TenderService) => string {
  const { t, locale } = useI18n();
  const all = useApi(() => servicesApi.categories(null), []);
  return (s) => {
    const c = tendersApi.canonicalService(s) ?? s;
    const cat = all.data?.find((x) => x.slug === c);
    if (cat) return localizedName(cat, locale);
    const up = c.toUpperCase();
    return FIXED_SERVICES.includes(up) ? t(`tenders.service.${up}`) : c;
  };
}
const FIXED_SERVICES = ['SUPPLY', 'OTHER', 'INSTALLATION', 'MAINTENANCE', 'REPAIR', 'MODERNIZATION'];

/**
 * «Services wanted»: the categories offered in the country, grouped, then SUPPLY / OTHER.
 * With `allLabel` it is a one-choice filter: one row of chips to swipe, «all» first, so the
 * list under it starts on the first screen.
 */
export function ServicePicker({
  countryCode,
  selected,
  onToggle,
  allLabel,
  onAll,
}: {
  countryCode: string | null;
  selected: tendersApi.TenderService[];
  onToggle: (s: tendersApi.TenderService) => void;
  allLabel?: string;
  onAll?: () => void;
}) {
  const { t, locale } = useI18n();
  const cats = useApi(() => servicesApi.categories(countryCode), [countryCode]);
  if (cats.loading && !cats.data) return <Loading />;
  const list = cats.data ?? [];
  const chip = (key: string, label: string) => (
    <Chip key={key} label={label} selected={selected.includes(key)} onPress={() => onToggle(key)} />
  );
  if (allLabel) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.strip}>
        <Chip label={allLabel} selected={!selected.length} onPress={onAll} />
        {list.map((c) => chip(c.slug, localizedName(c, locale)))}
        {tendersApi.TENDER_ONLY_SERVICES.map((s) => chip(s, t(`tenders.service.${s}`)))}
      </ScrollView>
    );
  }
  return (
    <View style={styles.list}>
      {servicesApi.SERVICE_CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <View key={g} style={styles.list}>
            <Text variant="caption" tone="muted">
              {t(`tenders.group.${g}`)}
            </Text>
            <View style={styles.wrap}>{items.map((c) => chip(c.slug, localizedName(c, locale)))}</View>
          </View>
        );
      })}
      <View style={styles.list}>
        <Text variant="caption" tone="muted">
          {t('tenders.group.OTHER')}
        </Text>
        <View style={styles.wrap}>
          {tendersApi.TENDER_ONLY_SERVICES.map((s) => chip(s, t(`tenders.service.${s}`)))}
        </View>
      </View>
    </View>
  );
}

/** «توريد قطع، تركيب مصاعد»: the services on one line, for rows. */
export function ServiceLine({ services }: { services: tendersApi.TenderService[] }) {
  const label = useServiceLabel();
  if (!services.length) return null;
  return (
    <Text variant="small" numberOfLines={1} style={styles.services}>
      {services.map(label).join(listSeparator())}
    </Text>
  );
}

export function ServiceBadges({ services }: { services: tendersApi.TenderService[] }) {
  const label = useServiceLabel();
  return (
    <View style={styles.wrap}>
      {services.map((s) => (
        <Badge key={s} label={label(s)} />
      ))}
    </View>
  );
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Private files: each tap asks for a 5-minute signed link and opens it. */
export function TenderFiles({ files }: { files: tendersApi.TenderFile[] }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  if (!files.length) return null;
  const open = async (f: tendersApi.TenderFile) => {
    setBusy(f.url);
    try {
      const { url } = await tendersApi.fileLink(f.url);
      await Linking.openURL(url);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('tenders.kit.openFailed')));
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={styles.list}>
      {files.map((f) => (
        <Button
          key={f.url}
          label={`${f.name} · ${kb(f.size)}`}
          variant="ghost"
          size="sm"
          icon="document-text-outline"
          loading={busy === f.url}
          onPress={() => void open(f)}
          accessibilityLabel={t('tenders.kit.openFile', { name: f.name })}
        />
      ))}
    </View>
  );
}

/** Any-format attachments (server re-checks type and 15 MB size). */
export function AttachmentsPicker({
  value,
  onChange,
  max = 15,
  beforePick,
}: {
  value: tendersApi.TenderFile[];
  onChange: (files: tendersApi.TenderFile[]) => void;
  max?: number;
  /** Return false to stop (e.g. the guest is asked to sign in: files upload to an account). */
  beforePick?: () => boolean;
}) {
  const { t } = useI18n();
  const [uploading, setUploading] = useState(false);
  const add = async () => {
    if (beforePick && !beforePick()) return;
    const { files, tooLarge } = await pickDocuments({ multiple: true, maxSizeMb: 15 });
    if (tooLarge.length) toast.error(t('tenders.kit.tooLarge', { names: tooLarge.join(', ') }));
    if (!files.length) return;
    setUploading(true);
    const added: tendersApi.TenderFile[] = [];
    try {
      for (const f of files.slice(0, Math.max(0, max - value.length))) added.push(await tendersApi.uploadFile(f));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('tenders.kit.uploadFailed')));
    } finally {
      setUploading(false);
      onChange([...value, ...added]);
    }
  };
  return (
    <View style={styles.list}>
      {value.map((f) => (
        <View key={f.url} style={styles.row}>
          <Text variant="small" style={styles.flex} numberOfLines={1}>
            {f.name} · {kb(f.size)}
          </Text>
          <Button
            label={t('tenders.kit.remove')}
            variant="ghost"
            size="sm"
            onPress={() => onChange(value.filter((x) => x.url !== f.url))}
            accessibilityLabel={t('tenders.kit.removeFile', { name: f.name })}
          />
        </View>
      ))}
      <Button label={t('tenders.kit.attach')} variant="outline" icon="attach-outline" loading={uploading} disabled={value.length >= max} onPress={() => void add()} />
      <Text variant="caption" tone="muted">
        {t('tenders.kit.attachHint')}
      </Text>
    </View>
  );
}

/** Pay a fee: wallet now, or bank transfer + receipt photo (finance confirms). */
export function FeePanel({
  title,
  freeAction,
  amount,
  currency,
  decimals,
  pending,
  onPay,
  onChanged,
}: {
  title: string;
  /** The button when nothing is due: «انشر المناقصة», «انضم إلى المناقصة». */
  freeAction: string;
  amount: number;
  currency: string;
  decimals: number;
  pending: tendersApi.TenderPayment | null;
  onPay: (m: tendersApi.TenderPayMethod) => Promise<tendersApi.TenderPayResult>;
  onChanged: () => void;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [bank, setBank] = useState<tendersApi.TenderBankDetails | null>(null);
  const [payment, setPayment] = useState<tendersApi.TenderPayment | null>(pending);

  const pay = async (m: tendersApi.TenderPayMethod) => {
    setBusy(m);
    try {
      const r = await onPay(m);
      if (m === 'BANK_TRANSFER' && amount > 0) {
        setBank(r.bankDetails);
        setPayment(r.payment);
      } else onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('tenders.kit.payFailed')));
    } finally {
      setBusy(null);
    }
  };

  const receipt = async () => {
    if (!payment) return;
    const picked = await pickImages(1);
    if (picked.status !== 'picked') return;
    setBusy('receipt');
    try {
      const file = await compressImage(picked.images[0], 'document');
      const { url } = await tendersApi.uploadReceipt(file);
      setPayment(await tendersApi.submitReceipt(payment.id, url));
      toast.success(t('tenders.kit.receiptSent'));
      onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('tenders.kit.receiptFailed')));
    } finally {
      setBusy(null);
    }
  };

  if (payment?.status === 'RECEIPT_SUBMITTED') {
    return (
      <Card>
        <Text>{t('tenders.kit.underReview', { ref: payment.referenceCode })}</Text>
      </Card>
    );
  }
  if (amount <= 0) {
    return (
      <Card>
        <Text variant="bodyStrong">{t('tenders.kit.free', { title })}</Text>
        <Button label={freeAction} variant="electric" loading={busy === 'WALLET'} onPress={() => void pay('WALLET')} />
      </Card>
    );
  }
  return (
    <Card style={styles.gap}>
      <Text variant="bodyStrong">
        {title}: {formatMoney(amount, currency, decimals, locale)}
      </Text>
      {payment?.status === 'REJECTED' && payment.rejectionReason ? (
        <Text tone="danger">{t('tenders.kit.rejected', { reason: payment.rejectionReason })}</Text>
      ) : null}
      <Button label={t('tenders.kit.payWallet')} variant="electric" icon="wallet-outline" loading={busy === 'WALLET'} disabled={!!busy} onPress={() => void pay('WALLET')} />
      <Button label={t('tenders.kit.payBank')} variant="outline" icon="business-outline" loading={busy === 'BANK_TRANSFER'} disabled={!!busy} onPress={() => void pay('BANK_TRANSFER')} />
      {(bank || payment?.status === 'PENDING') && (
        <View style={[styles.bank, { backgroundColor: theme.colors.muted }]}>
          {bank?.bankName ? <Text variant="small">{t('tenders.kit.bank', { name: bank.bankName })}</Text> : null}
          {bank?.accountName ? <Text variant="small">{t('tenders.kit.accountName', { name: bank.accountName })}</Text> : null}
          {bank?.accountNumber ? (
            <View style={styles.row}>
              <Text variant="small" style={styles.flex}>{t('tenders.kit.accountNumber', { value: bank.accountNumber })}</Text>
              <CopyButton value={bank.accountNumber} label={t('tenders.kit.copyAccount')} />
            </View>
          ) : null}
          {bank?.iban ? <Text variant="small">{t('tenders.kit.iban', { value: bank.iban })}</Text> : null}
          {bank?.instapay ? <Text variant="small">{t('tenders.kit.instapay', { value: bank.instapay })}</Text> : null}
          {payment ? (
            <View style={styles.row}>
              <Text variant="small" style={styles.flex}>{t('tenders.kit.reference', { ref: payment.referenceCode })}</Text>
              <CopyButton value={payment.referenceCode} label={t('tenders.kit.copyReference')} />
            </View>
          ) : null}
          <Button label={t('tenders.kit.uploadReceipt')} variant="outline" icon="camera-outline" loading={busy === 'receipt'} disabled={!payment} onPress={() => void receipt()} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  services: { fontSize: 13 },
  bleed: { marginHorizontal: -16 },
  strip: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  list: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  gap: { gap: 10 },
  bank: { gap: 6, padding: 12, borderRadius: 8 },
});
