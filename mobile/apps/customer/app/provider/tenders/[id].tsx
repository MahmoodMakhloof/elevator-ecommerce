/**
 * OWNER: agent "TENDERS". A bidder's tender (GET /bidder/tenders/:id): teaser →
 * entry fee (wallet, or transfer + receipt) → full file → sealed bid, editable
 * or withdrawable until the deadline → outcome (customer contact if won).
 */
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  ErrorState,
  Input,
  DetailSkeleton,
  Price,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  formatDate,
  normalizeDigits,
  placeLabel,
  tendersApi,
  toast,
  useApi,
  useCountries,
  useI18n,
  currencyLabel,
  joinList,
} from '@montra/core';
import { AttachmentsPicker, FeePanel, ServiceBadges, TenderFiles, TenderStatusBadge, useServiceLabel } from '../../../src/features/tenders/kit';
import { TenderHero, tenderFloor } from '../../../src/features/tenders/flows';
import { FollowUpBox, TeaserTrust } from '../../../src/features/services/ContractKit';
import { signedInOnly } from '../../../src/components/signedInOnly';

interface Form {
  total: string;
  perService: Partial<Record<tendersApi.TenderService, string>>;
  days: string;
  warranty: string;
  terms: string;
  notes: string;
  files: tendersApi.TenderFile[];
}

const EMPTY: Form = { total: '', perService: {}, days: '', warranty: '', terms: '', notes: '', files: [] };

function BidderTenderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const serviceLabel = useServiceLabel();
  const { data: d, error, loading, refreshing, refresh, reload, setData } = useApi(() => tendersApi.bidderGet(String(id)), [id]);
  const { data: countries } = useCountries(true);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (d?.joined && d.myBid) {
      const b = d.myBid;
      setForm({
        total: String(b.totalAmount),
        perService: Object.fromEntries(b.breakdown.map((x) => [x.service, String(x.amount)])),
        days: b.executionDays != null ? String(b.executionDays) : '',
        warranty: b.warranty ?? '',
        terms: b.paymentTerms ?? '',
        notes: b.notes ?? '',
        files: b.files,
      });
    }
  }, [d]);

  if (loading && !d) return <Screen padded={false}><DetailSkeleton blocks={3} /></Screen>;
  if (error || !d) return <Screen padded={false}><ErrorState error={error} onRetry={reload} /></Screen>;
  const tz = d.teaser;
  const contents = [
    tz.linesCount ? t('bids.list.lines', { count: tz.linesCount }) : '',
    tz.filesCount ? t('bids.list.files', { count: tz.filesCount }) : '',
  ].filter(Boolean);
  const num = (v: string) => Number(normalizeDigits(v).replace(',', '.'));

  const save = async () => {
    const total = num(form.total);
    if (!(total > 0)) return toast.error(t('bids.bidder.totalRequired'));
    setBusy('save');
    try {
      const breakdown = tz.services
        .filter((s) => form.perService[s] && num(form.perService[s]!) >= 0)
        .map((s) => ({ service: s, amount: num(form.perService[s]!) }));
      setData(
        await tendersApi.bid(tz.id, {
          totalAmount: total,
          breakdown,
          executionDays: form.days ? Math.round(num(form.days)) : undefined,
          warranty: form.warranty.trim() || undefined,
          paymentTerms: form.terms.trim() || undefined,
          notes: form.notes.trim() || undefined,
          attachments: form.files,
        }),
      );
      toast.success(t('bids.bidder.saved'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('bids.bidder.saveFailed')));
    } finally {
      setBusy(null);
    }
  };

  const withdraw = () =>
    Alert.alert(t('bids.bidder.withdraw'), t('bids.bidder.withdrawConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.confirm'),
        style: 'destructive',
        onPress: async () => {
          setBusy('withdraw');
          try {
            setData(await tendersApi.withdraw(tz.id));
          } catch (err) {
            toast.error(apiErrorMessage(err, t('bids.bidder.failed')));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: tz.reference }} />
      <TenderHero
        title={tz.title}
        badge={<TenderStatusBadge status={tz.status} />}
        meta={`${placeLabel({ region: tz.region, country: countries?.find((x) => x.code === tz.countryCode) }, locale)} · ${t('bids.list.deadlineAt', { date: formatDate(tz.deadline, locale, true) })}`}
        floor={tenderFloor(tz.status)}
        deadline={tz.status === 'OPEN' ? tz.deadline : null}
      />
      <ServiceBadges services={tz.services} />
      <TeaserTrust teaser={tz} />

      {!d.joined ? (
        <>
          <Card>
            <Text>
              {contents.length ? `${t('bids.bidder.holds', { contents: joinList(contents, locale) })} ` : ''}
              {t('bids.bidder.teaser')}
            </Text>
          </Card>
          {d.canJoin ? (
            <FeePanel
              title={t('bids.bidder.entryFee')}
              freeAction={t('bids.bidder.join')}
              amount={tz.entryFee}
              currency={tz.currency}
              decimals={tz.currencyDecimals}
              pending={d.pendingPayment}
              onPay={async (m) => {
                const r = await tendersApi.join(tz.id, m);
                if (r.joined) {
                  setData(r.detail);
                  toast.success(t('bids.bidder.joined'));
                }
                return r;
              }}
              onChanged={reload}
            />
          ) : d.pendingPayment?.status === 'RECEIPT_SUBMITTED' ? (
            <Card><Text>{t('bids.bidder.receiptReview')}</Text></Card>
          ) : !d.eligible ? (
            <Card><Text tone="warning">{t('bids.bidder.notEligible')}</Text></Card>
          ) : null}
        </>
      ) : (
        <>
          {d.outcome === 'WON' && d.customerContact ? (
            <Card style={styles.gap}>
              <Text variant="bodyStrong">{t('bids.bidder.won')}</Text>
              <Text>{d.customerContact.name}</Text>
              {d.customerContact.whatsappUrl ? (
                <Button label={t('bids.bidder.whatsapp')} variant="whatsapp" icon="logo-whatsapp" onPress={() => void Linking.openURL(d.customerContact!.whatsappUrl!)} />
              ) : null}
              {d.customerContact.phone ? (
                <Button label={d.customerContact.phone} variant="outline" icon="call-outline" accessibilityLabel={t('bids.bidder.call')} onPress={() => void Linking.openURL(`tel:${d.customerContact!.phone}`)} />
              ) : null}
            </Card>
          ) : null}
          {d.outcome === 'WON' && d.followUp ? (
            <FollowUpBox
              mine={d.followUp.mine}
              other={d.followUp.customer}
              otherKey="otherCustomer"
              submit={async (s) => setData(await tendersApi.bidderProgress(tz.id, s))}
              rate={{ allowed: !!d.canRateCustomer, done: d.myCustomerReview ?? null, submit: async (r, c) => setData(await tendersApi.rateCustomer(tz.id, r, c)) }}
            />
          ) : null}
          {d.outcome === 'LOST' ? <Card><Text>{t('bids.bidder.lost')}</Text></Card> : null}
          {d.outcome === 'CANCELLED' ? (
            <Card><Text>{d.participantStatus === 'REFUNDED' ? `${t('bids.bidder.cancelled')} ${t('bids.bidder.refunded')}` : t('bids.bidder.cancelled')}</Text></Card>
          ) : null}
          {d.outcome === 'EXPIRED' ? <Card><Text>{t('bids.bidder.expired')}</Text></Card> : null}

          <SectionHeader title={t('bids.bidder.file')} />
          <Card style={styles.gap}>
            {d.tender.description ? <Text>{d.tender.description}</Text> : null}
            {d.tender.siteVisitNote ? <Text variant="caption">{t('bids.bidder.siteVisit', { value: d.tender.siteVisitNote })}</Text> : null}
            <TenderFiles files={d.tender.files} />
            {d.tender.items.map((it) => (
              <View key={it.id} style={styles.head}>
                <Text variant="body" style={styles.flex}>{it.name}</Text>
                <Text variant="body" tabular style={styles.ltr}>{`${it.quantity} ${it.unit ?? ''}`.trim()}</Text>
              </View>
            ))}
          </Card>

          {d.canBid ? (
            <Card style={styles.gap}>
              <Text variant="bodyStrong">{d.myBid?.status === 'SUBMITTED' ? t('bids.bidder.editBid') : t('bids.bidder.placeBid')}</Text>
              <Input label={t('bids.bidder.total', { currency: currencyLabel(tz.currency, locale) })} value={form.total} onChangeText={(v) => setForm({ ...form, total: normalizeDigits(v) })} keyboardType="decimal-pad" ltr />
              {tz.services.length > 1
                ? tz.services.map((s) => (
                    <Input
                      key={s}
                      label={t('bids.bidder.perService', { service: serviceLabel(s) })}
                      value={form.perService[s] ?? ''}
                      onChangeText={(v) => setForm({ ...form, perService: { ...form.perService, [s]: normalizeDigits(v) } })}
                      keyboardType="decimal-pad"
                      ltr
                    />
                  ))
                : null}
              <Input label={t('bids.bidder.days')} value={form.days} onChangeText={(v) => setForm({ ...form, days: normalizeDigits(v) })} keyboardType="number-pad" ltr />
              <Input label={t('bids.bidder.warranty')} value={form.warranty} onChangeText={(v) => setForm({ ...form, warranty: v })} maxLength={200} />
              <Input label={t('bids.bidder.terms')} value={form.terms} onChangeText={(v) => setForm({ ...form, terms: v })} multiline maxLength={2000} />
              <Input label={t('bids.bidder.notes')} value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline maxLength={4000} />
              <Text variant="label">{t('bids.bidder.attachments')}</Text>
              <AttachmentsPicker value={form.files} onChange={(files) => setForm({ ...form, files })} max={10} />
              <Text variant="caption" tone="muted">{t('bids.bidder.sealedHint')}</Text>
              <Button label={t('bids.bidder.save')} size="lg" loading={busy === 'save'} disabled={!!busy} onPress={() => void save()} fullWidth />
              {d.myBid?.status === 'SUBMITTED' ? (
                <Pressable onPress={withdraw} disabled={!!busy} accessibilityRole="button" style={styles.quiet}>
                  <Text variant="bodyStrong" tone="danger">{t('bids.bidder.withdraw')}</Text>
                </Pressable>
              ) : null}
            </Card>
          ) : d.myBid ? (
            <Card style={styles.gap}>
              <Text variant="bodyStrong">{t('bids.bidder.yourBid')}</Text>
              {d.myBid.status === 'WITHDRAWN' ? (
                <Text>{t('bids.bidder.withdrawn')}</Text>
              ) : (
                <>
                  <View style={styles.head}>
                    <Text variant="body" tone="muted" style={styles.flex}>{t('flows.tender.total')}</Text>
                    <Price amount={d.myBid.totalAmount} currency={tz.currency} decimals={tz.currencyDecimals} variant="title" currencyStyle={{ fontSize: 13 }} />
                  </View>
                  <TenderFiles files={d.myBid.files} />
                </>
              )}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

export default signedInOnly('bids.screens.list', BidderTenderScreen);

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  gap: { gap: 8 },
  ltr: { writingDirection: 'ltr' },
  quiet: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
