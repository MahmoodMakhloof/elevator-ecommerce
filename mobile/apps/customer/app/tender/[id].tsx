/**
 * OWNER: agent "TENDERS". The owner's tender (GET /tenders/:id): pay the
 * creation fee, follow (counts only while bids are sealed), close early,
 * cancel (refund rules shown first), compare bids after close, award one
 * company (contacts are revealed both ways), and rate it.
 * v7 motion (visual only): sealed envelopes per real bid + countdown before
 * the deadline; envelopes open one by one into the comparison; «أقل سعر» on
 * the cheapest (the API sorts cheapest first); the «الفائز» stamp lands on award.
 */
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  Loading,
  LowestBadge,
  Reveal,
  SealedBox,
  Screen,
  SectionHeader,
  Stars,
  Text,
  WinnerStamp,
  apiErrorMessage,
  formatDate,
  formatMoney,
  localizedName,
  tendersApi,
  toast,
  useApi,
  useI18n,
  useSession,
} from '@montra/core';
import { FeePanel, ServiceBadges, TenderFiles, TenderStatusBadge, useServiceLabel } from '../../src/features/tenders/kit';
import { FollowUpBox, TeaserTrust } from '../../src/features/services/ContractKit';
import { GuestGate } from '../../src/components/GuestGate';

export default function TenderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const serviceLabel = useServiceLabel();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: tender, error, loading, refreshing, refresh, reload, setData } = useApi(() => tendersApi.get(String(id)), [id], { enabled: signedIn });
  const { data: fees } = useApi(() => (tender?.canPay ? tendersApi.fees(tender.countryCode) : Promise.resolve(null)), [tender?.canPay, tender?.countryCode]);
  const [busy, setBusy] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [justAwarded, setJustAwarded] = useState(false);

  if (!signedIn) return <Screen><GuestGate /></Screen>;
  if (loading && !tender) return <Loading />;
  if (error || !tender) return <ErrorState error={error} onRetry={reload} />;
  const tn = tender;
  const money = (n: number) => formatMoney(n, tn.currency, tn.currencyDecimals, locale);
  const pending = tn.payments.find((p) => p.purpose === 'CREATION' && ['PENDING', 'RECEIPT_SUBMITTED', 'REJECTED'].includes(p.status)) ?? null;

  const act = async (key: string, fn: () => Promise<tendersApi.OwnerTender | unknown>, ok?: string) => {
    setBusy(key);
    try {
      const r = await fn();
      if (r && typeof r === 'object' && 'reference' in r) setData(r as tendersApi.OwnerTender);
      else reload();
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('tenders.detail.failed')));
    } finally {
      setBusy(null);
    }
  };

  const ask = (title: string, message: string, onOk: () => void) =>
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.confirm'), style: 'destructive', onPress: onOk },
    ]);

  const cancel = () => {
    const p = tn.cancelPolicy;
    ask(
      t('tenders.detail.cancelTitle'),
      p?.refundCreation ? t('tenders.detail.cancelRefund') : p?.refundEntries === 'ALL' ? t('tenders.detail.cancelNoRefund') : t('tenders.detail.cancelPlain'),
      () => void act('cancel', () => tendersApi.cancel(tn.id), t('tenders.detail.cancelled')),
    );
  };

  const rateLater = tn.rateableAt && new Date(tn.rateableAt).getTime() > Date.now();

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: tn.reference }} />
      <View style={styles.head}>
        <Text variant="heading" style={styles.flex}>{tn.title}</Text>
        <TenderStatusBadge status={tn.status} />
      </View>
      <ServiceBadges services={tn.services} />
      <Text variant="caption" tone="muted">
        {t('tenders.detail.meta', { place: [localizedName(tn.region, locale), tn.countryCode].filter(Boolean).join(' · '), date: formatDate(tn.deadline, locale, true) })}
      </Text>
      {tn.hidden ? <Text tone="danger">{t('tenders.detail.hidden', { reason: tn.hideReason ?? '' })}</Text> : null}
      {tn.canEdit ? (
        <Button
          label={t('tenders.detail.edit')}
          variant="outline"
          size="sm"
          icon="create-outline"
          onPress={() => router.push({ pathname: '/tender/new', params: { edit: tn.id } } as Href)}
        />
      ) : null}

      {tn.canPay ? (
        <FeePanel
          title={t('tenders.detail.creationFee')}
          amount={pending?.status === 'PENDING' ? pending.amount : fees?.creationFee ?? tn.creationFee ?? 0}
          currency={tn.currency}
          decimals={tn.currencyDecimals}
          pending={pending}
          onPay={async (m) => {
            const r = await tendersApi.pay(tn.id, m);
            setData(r.tender);
            if (r.published) toast.success(t('tenders.detail.published'));
            return r;
          }}
          onChanged={reload}
        />
      ) : pending?.status === 'RECEIPT_SUBMITTED' ? (
        <Card><Text>{t('tenders.detail.receiptReview')}</Text></Card>
      ) : null}

      {['OPEN', 'CLOSED', 'AWARDED'].includes(tn.status) ? (
        <Card>
          <Text>{t('tenders.detail.counts', { companies: tn.participantsCount, bids: tn.bidsCount })}</Text>
          {!tn.bidsRevealed ? <Text variant="caption" tone="muted">{t('tenders.detail.sealed')}</Text> : null}
          {tn.canCloseEarly ? (
            <Button
              label={t('tenders.detail.closeEarly')}
              variant="outline"
              loading={busy === 'close'}
              onPress={() => ask(t('tenders.detail.closeEarly'), t('tenders.detail.closeEarlyConfirm'), () => void act('close', () => tendersApi.closeEarly(tn.id)))}
            />
          ) : null}
        </Card>
      ) : null}
      {tn.status === 'OPEN' && !tn.bidsRevealed ? (
        <SealedBox deadline={tn.deadline} count={tn.bidsCount} envelopes={tn.sealedBids} formatTime={(iso) => formatDate(iso, locale, true)} />
      ) : null}

      {tn.bids ? (
        <>
          <SectionHeader title={t('tenders.detail.compare')} />
          <Text variant="caption" tone="muted">{t('tenders.detail.compareHint')}</Text>
          {tn.bids.map((b, i) => (
            <Reveal key={b.id} id={b.id} index={i}>
            <Card style={styles.gap}>
              <View style={styles.head}>
                <Text variant="bodyStrong" style={styles.flex}>{b.bidder?.name ?? '—'}</Text>
                {b.bidder?.verified ? <Badge label={t('tenders.detail.verified')} tone="success" icon="checkmark-circle" /> : null}
                {b.isWinner ? <WinnerStamp animate={justAwarded} /> : null}
              </View>
              {b.bidder ? (
                <View style={styles.head}>
                  <Stars rating={b.bidder.rating} size={14} />
                  <Text variant="caption" tone="muted">{`${b.bidder.rating.toFixed(1)} (${b.bidder.ratingCount}) · ${t(`tenders.bidderKind.${b.bidder.kind}`)}`}</Text>
                </View>
              ) : null}
              <View style={styles.head}>
                <Text variant="heading">{money(b.totalAmount)}</Text>
                {i === 0 && (tn.bids?.length ?? 0) > 1 ? <LowestBadge /> : null}
              </View>
              {b.breakdown.map((x) => (
                <Text key={x.service} variant="small">{`${serviceLabel(x.service)}: ${money(x.amount)}`}</Text>
              ))}
              {b.executionDays != null ? <Text variant="small">{t('tenders.detail.days', { count: b.executionDays })}</Text> : null}
              {b.warranty ? <Text variant="small">{t('tenders.detail.warranty', { value: b.warranty })}</Text> : null}
              {b.paymentTerms ? <Text variant="small">{t('tenders.detail.terms', { value: b.paymentTerms })}</Text> : null}
              {b.notes ? <Text variant="small" tone="muted">{b.notes}</Text> : null}
              <TenderFiles files={b.files} />
              {tn.canAward ? (
                <Button
                  label={t('tenders.detail.award')}
                  variant="electric"
                  loading={busy === `award-${b.id}`}
                  disabled={!!busy}
                  onPress={() => ask(t('tenders.detail.award'), t('tenders.detail.awardConfirm', { name: b.bidder?.name ?? '' }), () => void act(`award-${b.id}`, () => tendersApi.award(tn.id, b.id), t('tenders.detail.awarded')).then(() => setJustAwarded(true)))}
                />
              ) : null}
            </Card>
            </Reveal>
          ))}
        </>
      ) : null}

      {tn.winnerContact ? (
        <Card style={styles.gap}>
          <Text variant="bodyStrong">{t('tenders.detail.contactWinner')}</Text>
          <Text>{tn.winnerContact.name}</Text>
          {tn.winnerContact.whatsappUrl ? (
            <Button label={t('tenders.detail.whatsapp')} variant="whatsapp" icon="logo-whatsapp" onPress={() => void Linking.openURL(tn.winnerContact!.whatsappUrl!)} />
          ) : null}
          {tn.winnerContact.phone ? (
            <Button label={tn.winnerContact.phone} variant="outline" icon="call-outline" onPress={() => void Linking.openURL(`tel:${tn.winnerContact!.phone}`)} accessibilityLabel={t('tenders.detail.call')} />
          ) : null}
          <Text variant="caption" tone="muted">{t('tenders.detail.directDeal')}</Text>
        </Card>
      ) : null}

      {tn.canRate ? (
        <Card style={styles.gap}>
          <Text variant="bodyStrong">{t('tenders.detail.rate')}</Text>
          {rateLater ? (
            <Text variant="small" tone="muted">{t('tenders.detail.rateLater', { date: formatDate(tn.rateableAt!, locale, true) })}</Text>
          ) : (
            <>
              <Stars rating={rating} size={32} onChange={setRating} />
              <Input value={comment} onChangeText={setComment} multiline maxLength={1000} placeholder={t('tenders.detail.rateComment')} />
              <Button
                label={t('tenders.detail.rateSend')}
                variant="electric"
                disabled={!rating}
                loading={busy === 'rate'}
                onPress={() => void act('rate', () => tendersApi.review(tn.id, rating, comment.trim() || undefined), t('tenders.detail.rated'))}
              />
            </>
          )}
        </Card>
      ) : null}

      {tn.status === 'AWARDED' && tn.followUp ? (
        <FollowUpBox
          mine={tn.followUp.mine}
          other={tn.followUp.company}
          otherKey="otherCompany"
          submit={async (s) => setData(await tendersApi.progress(tn.id, s))}
        />
      ) : null}
      {tn.companyReview ? <Text variant="small" tone="muted">{t('contracts.tender.companyRatedYou', { rating: tn.companyReview.rating })}</Text> : null}

      <SectionHeader title={t('tenders.detail.details')} />
      <TeaserTrust teaser={tn} />
      {tn.description ? <Text>{tn.description}</Text> : null}
      {tn.siteVisitNote ? <Text variant="small">{t('tenders.detail.siteVisit', { value: tn.siteVisitNote })}</Text> : null}
      <TenderFiles files={tn.files} />
      {tn.items.map((it) => (
        <Text key={it.id} variant="small">{`${it.name} — ${it.quantity} ${it.unit ?? ''}`}</Text>
      ))}

      {tn.canCancel ? <Button label={t('tenders.detail.cancel')} variant="ghost" loading={busy === 'cancel'} onPress={cancel} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  gap: { gap: 6 },
});
