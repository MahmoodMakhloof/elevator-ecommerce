/**
 * OWNER: agent "USED-MARKET". A «مطلوب» ad. The buyer sees the replies
 * (seller badge, pointed listing, note masked until «تواصل»), contacts and
 * rates repliers, closes the ad. A seller replies with one of their live
 * listings in that country and/or a short note.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  ErrorState,
  Input,
  Loading,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  formatDate,
  formatMoney,
  toast,
  useApi,
  useI18n,
  usedApi,
} from '@montra/core';
import { GuestGate } from '../../../src/components/GuestGate';
import { ContactSheet, RateSheet, ReportSheet, SellerLine, useCategoryName, usePriceLabel, useSignedInUser, type ReportTarget } from '../../../src/features/used/kit';

export default function WantedDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const user = useSignedInUser();
  const price = usePriceLabel();
  const catName = useCategoryName();
  const { data: w, error, loading, refreshing, refresh, reload } = useApi((signal) => usedApi.wanted(String(id), signal), [id, user?.id], { enabled: !!user });
  const myListings = useApi((signal) => usedApi.mine({ status: 'ACTIVE', limit: 50 }, signal), [user?.id], { enabled: !!user && !!w && !w.isMine });
  const [contact, setContact] = useState<usedApi.Contact | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [listingId, setListingId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  if (!user) return <GuestGate title={t('used.wanted.title')} />;
  if (loading && !w) return <Loading />;
  if (error && !w) return <ErrorState error={error} onRetry={reload} />;
  if (!w) return null;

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

  const mine = w.replies?.find((r) => r.isMine);
  const eligible = (myListings.data?.items ?? []).filter((l) => l.countryCode === w.countryCode);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: w.reference }} />
      <View style={styles.gap}>
        <Text variant="heading">{w.title}</Text>
        <View style={styles.row}>
          {w.category ? <Badge label={catName(w.category)} /> : null}
          {w.brand ? <Badge label={w.brand} /> : null}
        </View>
        {w.description ? <Text>{w.description}</Text> : null}
        <Text variant="caption" tone="muted">
          {w.maxBudget ? `${t('used.wanted.budgetLine', { amount: formatMoney(w.maxBudget, w.currency, 2, locale) })} · ` : ''}
          {t('used.wanted.expires', { date: formatDate(w.expiresAt, locale) })}
        </Text>
      </View>

      {w.isMine ? (
        <>
          {w.status === 'OPEN' ? (
            <Button label={t('used.wanted.close')} size="sm" variant="outline" loading={busy === 'close'} onPress={() => void run('close', async () => { await usedApi.wantedClose(w.id); await reload(); }, t('used.wanted.closed'))} />
          ) : null}
          <SectionHeader title={t('used.wanted.replies', { count: w.replies?.length ?? 0 })} />
          {!w.replies?.length ? <Text tone="muted">{t('used.wanted.noReplies')}</Text> : null}
          {w.replies?.map((r) => {
            const rateOpen = r.reveal && !r.reveal.reviewed && new Date(r.reveal.rateableAt).getTime() <= Date.now();
            return (
              <Card key={r.id}>
                <View style={styles.gap}>
                  <SellerLine seller={r.seller} onPress={r.seller ? () => router.push({ pathname: '/used/seller/[id]', params: { id: r.seller!.userId } } as Href) : undefined} />
                  {r.listing ? (
                    <Card onPress={() => router.push({ pathname: '/used/[id]', params: { id: r.listing!.id } } as Href)} accessibilityLabel={r.listing.title}>
                      <Text variant="bodyStrong">{r.listing.title}</Text>
                      <Text tone="primary">{price(r.listing)}</Text>
                    </Card>
                  ) : null}
                  {r.note ? <Text>{r.note}</Text> : null}
                  <Button
                    label={r.reveal ? t('used.listing.contactAgain') : t('used.listing.contact')}
                    variant="whatsapp"
                    icon="chatbubbles-outline"
                    loading={busy === r.id}
                    onPress={() => void run(r.id, async () => { setContact(await usedApi.wantedContact(r.id)); if (!r.reveal) await reload(); })}
                  />
                  {rateOpen ? <Button label={t('used.listing.rate')} size="sm" icon="star-outline" onPress={() => setRateId(r.reveal!.id)} /> : null}
                  {r.seller ? (
                    <Button label={t('used.report.seller')} size="sm" variant="ghost" icon="flag-outline" onPress={() => setReport({ targetType: 'SELLER', sellerUserId: r.seller!.userId })} />
                  ) : null}
                </View>
              </Card>
            );
          })}
        </>
      ) : (
        <>
          {mine ? (
            <Card>
              <Text variant="label">{t('used.wanted.yourReply')}</Text>
              {mine.listing ? <Text>{mine.listing.title}</Text> : null}
              {mine.note ? <Text tone="muted">{mine.note}</Text> : null}
            </Card>
          ) : null}
          {w.status === 'OPEN' ? (
            <View style={styles.gap}>
              <SectionHeader title={t('used.wanted.reply')} />
              {eligible.length ? (
                <View style={styles.row}>
                  {eligible.map((l) => (
                    <Chip key={l.id} label={l.title} selected={listingId === l.id} onPress={() => setListingId(listingId === l.id ? null : l.id)} />
                  ))}
                </View>
              ) : (
                <Text variant="caption" tone="muted">{t('used.wanted.noListings')}</Text>
              )}
              <Input label={t('used.wanted.replyNote')} value={note} onChangeText={setNote} multiline maxLength={500} />
              <Button
                label={t('used.wanted.send')}
                loading={busy === 'reply'}
                disabled={!listingId && !note.trim()}
                onPress={() => void run('reply', async () => { await usedApi.wantedReply(w.id, { listingId: listingId ?? undefined, note: note.trim() || undefined }); await reload(); }, t('used.wanted.sent'))}
              />
            </View>
          ) : null}
          <Button label={t('used.report.wanted')} size="sm" variant="ghost" icon="flag-outline" onPress={() => setReport({ targetType: 'WANTED', wantedId: w.id })} />
        </>
      )}
      <ContactSheet contact={contact} onClose={() => setContact(null)} />
      <RateSheet revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); void reload(); }} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8, marginVertical: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
