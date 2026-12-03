/**
 * OWNER: agent "USED-MARKET". A used-market listing. Buyers: photos, details,
 * safety notice, seller badge/rating, «تواصل» (records the reveal and shows
 * WhatsApp/call), save, share, report, rate (24 h after contact). The seller:
 * status, stats, edit, renew, reserved/sold, delete.
 */
import { useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Divider,
  ErrorState,
  ImageGrid,
  ImageViewer,
  Loading,
  Screen,
  Text,
  apiErrorMessage,
  config,
  formatDate,
  toast,
  useApi,
  useI18n,
  usedApi,
} from '@montra/core';
import { ContactSheet, OwnerQuickActions, RateSheet, ReportSheet, SafetyNotice, SellerLine, UsedFiles, UsedStatusBadge, useCategoryName, usePriceLabel, type ReportTarget } from '../../src/features/used/kit';
import { NewEquivalentCard } from '../../src/features/used/StoreLink';
import { useUsedGate } from '../../src/features/used/gate';

export default function UsedListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const gate = useUsedGate();
  const price = usePriceLabel();
  const catName = useCategoryName();
  const { data: l, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => usedApi.listing(String(id), signal), [id]);
  const [viewer, setViewer] = useState<number | null>(null);
  const [contact, setContact] = useState<usedApi.Contact | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !l) return <Loading />;
  if (error && !l) return <ErrorState error={error} onRetry={reload} />;
  if (!l) return null;

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast.success(done);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      setBusy(null);
    }
  };

  const onContact = () => {
    if (!gate()) return;
    void run('contact', async () => {
      const c = await usedApi.contact(l.id);
      setContact(c);
      setData({ ...l, title: c.title ?? l.title, description: c.description ?? l.description, documents: c.documents ?? l.documents, contactMasked: false, reveal: l.reveal ?? { id: c.revealId, createdAt: c.revealedAt, rateableAt: c.rateableAt, reviewed: false } });
    });
  };
  const onFavorite = () => {
    if (!gate()) return;
    void run('fav', async () => {
      const r = l.isFavorite ? await usedApi.unfavorite(l.id) : await usedApi.favorite(l.id);
      setData({ ...l, isFavorite: r.favorite });
    });
  };
  const onShare = () => {
    const url = `${config.webUrl}/used/${l.id}`;
    void Share.share({ message: t('used.listing.shareText', { title: l.title, url }), url });
  };
  const setStatus = (s: 'ACTIVE' | 'RESERVED') => void run(s, async () => setData(await usedApi.setStatus(l.id, s)));
  const onRemove = () =>
    Alert.alert(t('used.listing.removeConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('used.listing.remove'),
        style: 'destructive',
        onPress: () =>
          void run('remove', async () => {
            await usedApi.remove(l.id);
            toast.success(t('used.listing.removed'));
            router.back();
          }),
      },
    ]);

  const rateOpen = l.reveal && !l.reveal.reviewed && new Date(l.reveal.rateableAt).getTime() <= Date.now();

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: l.reference }} />
      <ImageGrid images={l.images} size={104} onPressImage={setViewer} />
      <ImageViewer images={l.images} index={viewer} onClose={() => setViewer(null)} />
      <View style={styles.gap}>
        <Text variant="heading">{l.title}</Text>
        <Text variant="subheading" tone="primary">{price(l)}</Text>
        <View style={styles.row}>
          <UsedStatusBadge status={l.status} />
          {l.category ? <Badge label={catName(l.category)} tone={l.safetyCritical ? 'warning' : 'neutral'} /> : null}
          {l.condition ? <Badge label={t(`used.condition.${l.condition}`)} /> : null}
          {l.featured ? <Badge label={t('used.listing.featured')} tone="electric" /> : null}
        </View>
      </View>
      {l.safetyCritical ? <SafetyNotice /> : null}

      {l.isMine ? (
        <Card>
          <View style={styles.gap}>
            <OwnerQuickActions item={l} onChanged={setData} />
            {l.status === 'PENDING_REVIEW' ? <Text tone="warning">{t('used.listing.pending')}</Text> : null}
            {l.status === 'REJECTED' && l.rejectionReason ? <Text tone="danger">{t('used.listing.rejected', { reason: l.rejectionReason })}</Text> : null}
            {l.hiddenAt ? <Text tone="danger">{t('used.listing.hidden', { reason: l.hiddenReason ?? '' })}</Text> : null}
            <Text variant="caption" tone="muted">
              {t('used.listing.stats', { views: l.viewsCount ?? 0, reveals: l.revealsCount ?? 0 })} · {t('used.listing.expires', { date: formatDate(l.expiresAt, locale) })}
            </Text>
            <View style={styles.row}>
              {l.status !== 'SOLD' ? (
                <Button label={t('used.listing.edit')} size="sm" variant="outline" icon="create-outline" onPress={() => router.push({ pathname: '/used/new', params: { id: l.id } } as Href)} />
              ) : null}
              {l.status === 'ACTIVE' ? <Button label={t('used.listing.markReserved')} size="sm" variant="outline" loading={busy === 'RESERVED'} onPress={() => setStatus('RESERVED')} /> : null}
              {l.status === 'RESERVED' ? <Button label={t('used.listing.markActive')} size="sm" variant="outline" loading={busy === 'ACTIVE'} onPress={() => setStatus('ACTIVE')} /> : null}
              <Button label={t('used.listing.remove')} size="sm" variant="destructive" loading={busy === 'remove'} onPress={onRemove} />
            </View>
          </View>
        </Card>
      ) : (
        <View style={styles.gap}>
          <Button
            label={l.reveal ? t('used.listing.contactAgain') : t('used.listing.contact')}
            variant="whatsapp"
            icon="chatbubbles-outline"
            fullWidth
            loading={busy === 'contact'}
            onPress={onContact}
          />
          <View style={styles.row}>
            <Button label={l.isFavorite ? t('used.listing.saved') : t('used.listing.save')} size="sm" variant="outline" icon={l.isFavorite ? 'heart' : 'heart-outline'} loading={busy === 'fav'} onPress={onFavorite} />
            <Button label={t('used.listing.share')} size="sm" variant="outline" icon="share-social-outline" onPress={onShare} />
            <Button label={t('used.listing.report')} size="sm" variant="ghost" icon="flag-outline" onPress={() => gate() && setReport({ targetType: 'LISTING', listingId: l.id })} />
          </View>
          {l.reveal ? (
            l.reveal.reviewed ? (
              <Text variant="caption" tone="success">{t('used.listing.rated')}</Text>
            ) : rateOpen ? (
              <Button label={t('used.listing.rate')} size="sm" icon="star-outline" onPress={() => setRateId(l.reveal!.id)} />
            ) : (
              <Text variant="caption" tone="muted">{t('used.listing.rateAfter', { date: formatDate(l.reveal.rateableAt, locale, true) })}</Text>
            )
          ) : null}
        </View>
      )}

      <Divider />
      <View style={styles.gap}>
        {l.brand ? <Text>{t('used.listing.brand', { brand: l.brand })}</Text> : null}
        {l.model ? <Text>{t('used.listing.model', { model: l.model })}</Text> : null}
        {l.year ? <Text>{t('used.listing.year', { year: l.year })}</Text> : null}
        <Text>{t('used.listing.quantity', { count: l.quantity })}</Text>
        {l.description ? <Text>{l.description}</Text> : null}
        {l.contactMasked ? <Text variant="caption" tone="muted">{t('used.listing.maskedHint')}</Text> : null}
        {l.documents.length ? (
          <>
            <Text variant="bodyStrong">{t('used.listing.documents')}</Text>
            <UsedFiles files={l.documents} />
          </>
        ) : l.documentsCount ? (
          <Text variant="caption" tone="muted">{t('used.listing.documentsLocked', { count: l.documentsCount })}</Text>
        ) : null}
        <Text variant="caption" tone="muted">{t('used.listing.reference', { ref: l.reference })}</Text>
      </View>

      {!l.isMine && l.seller ? (
        <Card>
          <View style={styles.gap}>
            <Text variant="caption" tone="muted">{t('used.listing.seller')}</Text>
            <SellerLine seller={l.seller} onPress={() => router.push({ pathname: '/used/seller/[id]', params: { id: l.seller!.userId } } as Href)} />
            <View style={styles.row}>
              <Button label={t('used.listing.sellerPage')} size="sm" variant="ghost" onPress={() => router.push({ pathname: '/used/seller/[id]', params: { id: l.seller!.userId } } as Href)} />
              <Button label={t('used.report.seller')} size="sm" variant="ghost" icon="flag-outline" onPress={() => gate() && setReport({ targetType: 'SELLER', sellerUserId: l.seller!.userId, listingId: l.id })} />
            </View>
          </View>
        </Card>
      ) : null}
      {l.status === 'ACTIVE' || l.status === 'RESERVED' ? <NewEquivalentCard listingId={l.id} /> : null}
      <Text variant="caption" tone="muted">{t('used.listing.disclaimer')}</Text>

      <ContactSheet contact={contact} onClose={() => setContact(null)} />
      <RateSheet revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); void reload(); }} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8, marginVertical: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
