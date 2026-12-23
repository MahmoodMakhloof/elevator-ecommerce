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
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  DetailSkeleton,
  Divider,
  Input,
  Modal,
  Price,
  Reveal,
  SealedBox,
  Screen,
  SectionHeader,
  Stars,
  Text,
  apiErrorMessage,
  formatDate,
  placeLabel,
  tendersApi,
  toast,
  useApi,
  useCountries,
  useI18n,
  useSession,
} from '@montra/core';
import { FeePanel, ServiceBadges, TenderFiles, TenderStatusBadge, useServiceLabel } from '../../src/features/tenders/kit';
import { FollowUpBox, TeaserTrust } from '../../src/features/services/ContractKit';
import { GuestGate } from '../../src/components/GuestGate';
import { BidRow, TenderHero, tenderFloor } from '../../src/features/tenders/flows';
import { SupportAboutRow } from '../../src/features/support/ref';

export default function TenderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const serviceLabel = useServiceLabel();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data: tender, error, loading, refreshing, refresh, reload, setData } = useApi(() => tendersApi.get(String(id)), [id], { enabled: signedIn });
  const { data: countries } = useCountries(true);
  const { data: fees } = useApi(() => (tender?.canPay ? tendersApi.fees(tender.countryCode) : Promise.resolve(null)), [tender?.canPay, tender?.countryCode]);
  const [busy, setBusy] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [justAwarded, setJustAwarded] = useState(false);
  const [openBid, setOpenBid] = useState<string | null>(null);

  if (!signedIn) return <Screen><GuestGate title={t('tenders.screens.mine')} /></Screen>;
  if (loading && !tender) return <Screen padded={false}><DetailSkeleton blocks={3} /></Screen>;
  if (error || !tender) return <Screen padded={false}><ErrorState error={error} onRetry={reload} /></Screen>;
  const tn = tender;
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

  const live = ['OPEN', 'CLOSED', 'AWARDED'].includes(tn.status);
  const bid = openBid ? tn.bids?.find((b) => b.id === openBid) ?? null : null;
  const award = (b: tendersApi.OwnerTenderBid) =>
    ask(t('tenders.detail.award'), t('tenders.detail.awardConfirm', { name: b.bidder?.name ?? '' }), () =>
      void act(`award-${b.id}`, () => tendersApi.award(tn.id, b.id), t('tenders.detail.awarded')).then(() => {
        setJustAwarded(true);
        setOpenBid(null);
      }),
    );

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: tn.reference }} />
      <TenderHero
        title={tn.title}
        badge={<TenderStatusBadge status={tn.status} />}
        meta={t('tenders.detail.meta', { place: placeLabel({ region: tn.region, country: countries?.find((x) => x.code === tn.countryCode) }, locale), date: formatDate(tn.deadline, locale, true) })}
        floor={tenderFloor(tn.status, !!tn.review)}
        deadline={tn.status === 'OPEN' ? tn.deadline : null}
        bidsCount={live ? tn.bidsCount : null}
      />
      {tn.hidden ? <Text tone="danger">{t('tenders.detail.hidden', { reason: tn.hideReason ?? '' })}</Text> : null}

      {tn.canPay ? (
        <FeePanel
          title={t('tenders.detail.creationFee')}
          freeAction={t('tenders.detail.publish')}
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

      {live ? <Text variant="caption" tone="muted">{`${t('contracts.tender.joined', { count: tn.participantsCount })} · ${t('tenders.list.bids', { count: tn.bidsCount })}`}</Text> : null}
      {tn.status === 'OPEN' && !tn.bidsRevealed ? <SealedBox deadline={tn.deadline} count={tn.bidsCount} envelopes={tn.sealedBids} formatTime={(iso) => formatDate(iso, locale, true)} /> : null}

      {tn.bids ? (
        <>
          <SectionHeader title={t('tenders.detail.compare')} />
          <Text variant="caption" tone="muted">{t('tenders.detail.compareHint')}</Text>
          <Card padded={false}>
            {tn.bids.map((b, i) => (
              <Reveal key={b.id} id={b.id} index={i}>
                {i > 0 ? <Divider /> : null}
                <BidRow
                  name={b.bidder?.name ?? '—'}
                  rating={b.bidder?.rating}
                  ratingCount={b.bidder?.ratingCount}
                  days={b.executionDays != null ? t('tenders.detail.days', { count: b.executionDays }) : null}
                  total={b.totalAmount}
                  currency={tn.currency}
                  decimals={tn.currencyDecimals}
                  lowest={i === 0 && (tn.bids?.length ?? 0) > 1}
                  winner={b.isWinner}
                  justAwarded={justAwarded}
                  onPress={() => setOpenBid(b.id)}
                />
              </Reveal>
            ))}
          </Card>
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
            <Text variant="caption" tone="muted">{t('tenders.detail.rateLater', { date: formatDate(tn.rateableAt!, locale, true) })}</Text>
          ) : (
            <>
              <Stars rating={rating} size={32} onChange={setRating} />
              <Input value={comment} onChangeText={setComment} multiline maxLength={1000} placeholder={t('tenders.detail.rateComment')} />
              <Button
                label={t('tenders.detail.rateSend')}
                size="lg"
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
      {tn.companyReview ? <Text variant="caption" tone="muted">{t('contracts.tender.companyRatedYou', { rating: tn.companyReview.rating })}</Text> : null}

      <SectionHeader title={t('tenders.detail.details')} />
      <Card style={styles.gap}>
        <ServiceBadges services={tn.services} />
        <TeaserTrust teaser={tn} />
        {tn.description ? <Text>{tn.description}</Text> : null}
        {tn.siteVisitNote ? <Text variant="caption">{t('tenders.detail.siteVisit', { value: tn.siteVisitNote })}</Text> : null}
        <TenderFiles files={tn.files} />
        {tn.items.map((it) => (
          <View key={it.id} style={styles.line}>
            <Text variant="body" style={styles.flex}>{it.name}</Text>
            <Text variant="body" tabular style={styles.ltr}>{`${it.quantity} ${it.unit ?? ''}`.trim()}</Text>
          </View>
        ))}
      </Card>

      {tn.canEdit ? (
        <Button
          label={t('tenders.detail.edit')}
          variant="outline"
          icon="create-outline"
          onPress={() => router.push({ pathname: '/tender/new', params: { edit: tn.id } } as Href)}
          fullWidth
        />
      ) : null}
      {tn.canCloseEarly ? (
        <Button
          label={t('tenders.detail.closeEarly')}
          variant="outline"
          loading={busy === 'close'}
          onPress={() => ask(t('tenders.detail.closeEarly'), t('tenders.detail.closeEarlyConfirm'), () => void act('close', () => tendersApi.closeEarly(tn.id)))}
          fullWidth
        />
      ) : null}
      {tn.canCancel ? (
        <Pressable onPress={cancel} disabled={busy === 'cancel'} accessibilityRole="button" style={styles.quiet}>
          <Text variant="bodyStrong" tone="danger">{t('tenders.detail.cancel')}</Text>
        </Pressable>
      ) : null}

      {/* The bid sheet: details and the only «ترسية». */}
      <Modal
        visible={!!bid}
        onClose={() => setOpenBid(null)}
        title={bid?.bidder?.name ?? t('flows.tender.bidSheet')}
        footer={
          bid && tn.canAward && !bid.isWinner ? (
            <Button label={t('tenders.detail.award')} size="lg" loading={busy === `award-${bid.id}`} disabled={!!busy} onPress={() => award(bid)} fullWidth />
          ) : undefined
        }
      >
        {bid ? (
          <View style={styles.gap}>
            <View style={styles.line}>
              <Text variant="caption" tone="muted" style={styles.flex}>{t('flows.tender.total')}</Text>
              <Price amount={bid.totalAmount} currency={tn.currency} decimals={tn.currencyDecimals} variant="title" currencyStyle={{ fontSize: 13 }} />
            </View>
            {bid.bidder ? (
              <View style={styles.line}>
                <Stars rating={bid.bidder.rating} size={14} />
                <Text variant="caption" tone="muted" style={styles.flex}>{`${bid.bidder.rating.toFixed(1)} (${bid.bidder.ratingCount}) · ${t(`tenders.bidderKind.${bid.bidder.kind}`)}`}</Text>
                {bid.bidder.verified ? <Badge label={t('tenders.detail.verified')} tone="verified" icon="checkmark-circle" /> : null}
              </View>
            ) : null}
            <Divider />
            {bid.breakdown.map((x) => (
              <View key={x.service} style={styles.line}>
                <Text variant="body" tone="muted" style={styles.flex}>{serviceLabel(x.service)}</Text>
                <Price amount={x.amount} currency={tn.currency} decimals={tn.currencyDecimals} variant="bodyStrong" />
              </View>
            ))}
            {bid.executionDays != null ? <Text variant="body">{t('tenders.detail.days', { count: bid.executionDays })}</Text> : null}
            {bid.warranty ? <Text variant="body">{t('tenders.detail.warranty', { value: bid.warranty })}</Text> : null}
            {bid.paymentTerms ? <Text variant="body">{t('tenders.detail.terms', { value: bid.paymentTerms })}</Text> : null}
            {bid.notes ? <Text variant="body" tone="muted">{bid.notes}</Text> : null}
            <TenderFiles files={bid.files} />
          </View>
        ) : null}
      </Modal>
      <SupportAboutRow type="TENDER" id={tn.id} label={t('buyer.tender.ref', { reference: tn.reference })} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ltr: { writingDirection: 'ltr' },
  quiet: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
