/**
 * OWNER: agent "USED-MARKET". A used-market listing. Buyers: large photos, the
 * price, details, safety notice, seller badge/rating, and one primary «تواصل مع
 * البائع» pinned at the bottom (records the reveal and shows WhatsApp/call); save
 * and share in the header, report at the end, rate 24 h after contact. The seller:
 * status, stats, edit, renew, reserved/sold, delete.
 */
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  apiErrorMessage,
  Badge,
  Button,
  Card,
  config,
  DetailSkeleton,
  ErrorState,
  formatDate,
  Icon,
  ImageViewer,
  localizeCity,
  PhotoPager,
  relativeTime,
  Screen,
  Text,
  toast,
  useApi,
  usedApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { ContactSheet, OwnerQuickActions, RateSheet, ReportSheet, SafetyNotice, SellerLine, UsedFiles, UsedPrice, UsedStatusBadge, useCategoryName, type ReportTarget } from '../../src/features/used/kit';
import { NewEquivalentCard } from '../../src/features/used/StoreLink';
import { useUsedGate } from '../../src/features/used/gate';

export default function UsedListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const gate = useUsedGate();
  const catName = useCategoryName();
  const { data: l, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => usedApi.listing(String(id), signal), [id]);
  const [viewer, setViewer] = useState<number | null>(null);
  const [contact, setContact] = useState<usedApi.Contact | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !l) return <DetailSkeleton />;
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
      const r = await usedApi.contact(l.id);
      setContact(r);
      setData({ ...l, title: r.title ?? l.title, description: r.description ?? l.description, documents: r.documents ?? l.documents, contactMasked: false, reveal: l.reveal ?? { id: r.revealId, createdAt: r.revealedAt, rateableAt: r.rateableAt, reviewed: false } });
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
  const place = [localizeCity(l.city, locale), l.region ? (locale === 'ar' ? l.region.nameAr : l.region.nameEn) : null, l.country ? (locale === 'ar' ? l.country.nameAr : l.country.nameEn) : null].filter(Boolean).join(' · ');
  const details: Array<[string, string]> = [
    ...(l.category ? [[t('used.form.category'), catName(l.category)] as [string, string]] : []),
    ...(l.condition ? [[t('used.form.condition'), t(`used.condition.${l.condition}`)] as [string, string]] : []),
    ...(l.brand ? [[t('used.form.brand'), l.brand] as [string, string]] : []),
    ...(l.model ? [[t('used.form.model'), l.model] as [string, string]] : []),
    ...(l.year ? [[t('used.form.year'), String(l.year)] as [string, string]] : []),
    [t('used.form.quantity'), String(l.quantity)],
  ];

  return (
    <Screen
      scroll
      padded={false}
      refreshing={refreshing}
      onRefresh={refresh}
      edges={l.isMine ? [] : ['bottom']}
      footer={
        l.isMine ? undefined : (
          <Button label={l.reveal ? t('used.listing.contactAgain') : t('used.listing.contactSeller')} icon="chatbubbles-outline" fullWidth loading={busy === 'contact'} onPress={onContact} />
        )
      }
    >
      <Stack.Screen
        options={{
          title: t('used.listing.screen'),
          headerRight: () => (
            <View style={styles.header}>
              {l.isMine ? null : (
                <Pressable onPress={onFavorite} disabled={busy === 'fav'} accessibilityRole="button" accessibilityLabel={t(l.isFavorite ? 'used.listing.saved' : 'used.listing.save')} accessibilityState={{ selected: l.isFavorite }} style={styles.icon}>
                  <Icon name={l.isFavorite ? 'heart' : 'heart-outline'} size={24} color={l.isFavorite ? c.danger : c.text} />
                </Pressable>
              )}
              <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={t('used.listing.share')} style={styles.icon}>
                <Icon name="share-social-outline" size={22} color={c.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <PhotoPager images={l.images} onPressImage={setViewer} />
      <ImageViewer images={l.images} index={viewer} onClose={() => setViewer(null)} />

      <View style={styles.body}>
        <View style={styles.gap}>
          <Text variant="title" accessibilityRole="header">{l.title}</Text>
          <UsedPrice item={l} big />
          <Text variant="caption" tone="muted">
            {[place, l.publishedAt ? t('used.listing.posted', { time: relativeTime(l.publishedAt, t) }) : null].filter(Boolean).join(' · ')}
          </Text>
          {/* «نشط» means nothing to a buyer: only a listing that is not simply on sale says so. */}
          {l.isMine || l.status !== 'ACTIVE' || l.featured ? (
            <View style={styles.row}>
              {l.isMine || l.status !== 'ACTIVE' ? <UsedStatusBadge status={l.status} /> : null}
              {l.featured ? <Badge label={t('used.listing.featured')} tone="electric" /> : null}
            </View>
          ) : null}
        </View>
        {l.safetyCritical ? <SafetyNotice documents={l.documentsCount} /> : null}

        {l.isMine ? (
          <Card style={styles.card}>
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
          </Card>
        ) : l.reveal ? (
          l.reveal.reviewed ? (
            <Text variant="caption" tone="success">{t('used.listing.rated')}</Text>
          ) : rateOpen ? (
            <Button label={t('used.listing.rate')} variant="outline" icon="star-outline" onPress={() => setRateId(l.reveal!.id)} fullWidth />
          ) : (
            <Text variant="caption" tone="muted">{t('used.listing.rateAfter', { date: formatDate(l.reveal.rateableAt, locale, true) })}</Text>
          )
        ) : null}

        <Card style={styles.card}>
          <Text variant="subheading">{t('used.listing.details')}</Text>
          {l.description ? <Text>{l.description}</Text> : null}
          {l.contactMasked ? <Text variant="caption" tone="muted">{t('used.listing.maskedHint')}</Text> : null}
          <View>
            {details.map(([label, value], i) => (
              <View key={label} style={[styles.detail, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                <Text variant="caption" tone="muted">{label}</Text>
                <Text variant="label" tabular style={styles.value}>{value}</Text>
              </View>
            ))}
          </View>
          {l.documents.length ? (
            <>
              <Text variant="bodyStrong">{t('used.listing.documents')}</Text>
              <UsedFiles files={l.documents} />
            </>
          ) : l.documentsCount ? (
            <Text variant="caption" tone="muted">{t('used.listing.documentsLocked', { count: l.documentsCount })}</Text>
          ) : null}
        </Card>

        {!l.isMine && l.seller ? (
          <Card style={styles.card}>
            <Text variant="caption" tone="muted">{t('used.listing.seller')}</Text>
            <SellerLine seller={l.seller} onPress={() => router.push({ pathname: '/used/seller/[id]', params: { id: l.seller!.userId } } as Href)} />
            <View style={styles.row}>
              <Button label={t('used.listing.sellerPage')} size="sm" variant="ghost" onPress={() => router.push({ pathname: '/used/seller/[id]', params: { id: l.seller!.userId } } as Href)} />
              <Button label={t('used.report.seller')} size="sm" variant="ghost" icon="flag-outline" onPress={() => gate() && setReport({ targetType: 'SELLER', sellerUserId: l.seller!.userId, listingId: l.id })} />
            </View>
          </Card>
        ) : null}
        {l.status === 'ACTIVE' || l.status === 'RESERVED' ? <NewEquivalentCard listingId={l.id} /> : null}
        <View style={styles.gap}>
          <Text variant="caption" tone="muted">{t('used.listing.disclaimer')}</Text>
          <View style={styles.end}>
            <Text variant="small" tone="muted">{t('used.listing.reference', { ref: l.reference })}</Text>
            {l.isMine ? null : (
              <Button label={t('used.report.listing')} size="sm" variant="ghost" icon="flag-outline" onPress={() => gate() && setReport({ targetType: 'LISTING', listingId: l.id })} />
            )}
          </View>
        </View>
      </View>

      <ContactSheet contact={contact} onClose={() => setContact(null)} />
      <RateSheet revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); void reload(); }} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 16 },
  gap: { gap: 6 },
  card: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  detail: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 44 },
  value: { flexShrink: 1 },
  end: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
});
