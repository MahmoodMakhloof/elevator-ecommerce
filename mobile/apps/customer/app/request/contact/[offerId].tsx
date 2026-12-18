/**
 * OWNER: agent "customer-market" — T-Contact «تواصل مع التاجر». A contact already
 * revealed comes with the request (offers[].contact) and is shown directly; only a new
 * reveal calls POST /market/offers/:id/contact (recorded, it unlocks the rating; budget
 * 60 new / hour). Shows the floors (التواصل), the trader card (big
 * LTR number, address, opening status), three actions (اتصال · واتساب ·
 * الموقع), one reassurance line with the price and when «هل اشتريت؟» will be
 * asked (the request's dealAskAt once known, else dealAskDelayMs), then the rating (when open) and «هل اشتريت؟» (T-Deal).
 * A 429 on the reveal waits out the server's `retryAfter` before «إعادة المحاولة» comes back;
 * a retry reloads only what failed.
 * Params: `offerId`, `requestId`.
 */

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  Avatar,
  Button,
  Card,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  FloorIndicator,
  Icon,
  Rise,
  Screen,
  Stars,
  Text,
  elevation,
  formatDate,
  formatMoney,
  formatPhone,
  isApiError,
  marketApi,
  marketFloors,
  relativeTime,
  useApi,
  useI18n,
  useMarketCopy,
  useSession,
  useTheme,
  type IconName,
  type TraderContact,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { callPhone, openUrl, openWhatsApp } from '../../../src/features/market/contactLinks';
import { DealSheet } from '../../../src/features/market/DealSheet';
import { openingLine } from '../../../src/features/market/openingHours';
import { RateForm } from '../../../src/features/market/RateForm';
import { offerFloor } from '../../../src/features/market/stage';

export default function ContactScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const { offerId, requestId } = useLocalSearchParams<{ offerId: string; requestId: string }>();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const req = useApi(() => marketApi.getMyRequest(String(requestId)), [requestId], { enabled: signedIn && !!requestId });
  // Wait for the request: if this offer's contact is already there, no POST (no reveal budget spent).
  const known = req.data?.offers.find((o) => o.id === offerId)?.contact ?? null;
  const needReveal = !!req.data && !known;
  const reveal = useApi(() => marketApi.revealContact(String(offerId)), [offerId], { enabled: signedIn && !!offerId && needReveal });
  const [dealOpen, setDealOpen] = useState(false);
  const refreshedAfterReveal = useRef(false);
  const err = req.error ?? (needReveal ? reveal.error : null);
  const limited = isApiError(err) && err.status === 429;
  // 429 from the throttle guard: `{ retryAfter: <seconds> }` (also the Retry-After header).
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!limited) {
      setRetryAt(null);
      return;
    }
    const body = isApiError(err) ? (err.body as { retryAfter?: unknown } | null) : null;
    const seconds = Number(body && typeof body === 'object' ? body.retryAfter : NaN);
    setRetryAt(Number.isFinite(seconds) && seconds > 0 ? Date.now() + Math.min(seconds, 3600) * 1000 : null);
    setNow(Date.now());
  }, [limited, err]);
  const waitSeconds = retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;
  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds, now]);

  // The reveal changes the request (contacted, rateableAt, deal card): reload it once.
  useEffect(() => {
    if (reveal.data && !refreshedAfterReveal.current) {
      refreshedAfterReveal.current = true;
      void req.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal.data]);

  const header = <Stack.Screen options={{ title: t('journey.contact.title') }} />;
  if (!signedIn) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt />
      </Screen>
    );
  }
  if (req.loading || (needReveal && reveal.loading)) {
    return (
      <Screen padded={false}>
        {header}
        <DetailSkeleton blocks={3} />
      </Screen>
    );
  }
  if (err || !req.data || (needReveal && !reveal.data)) {
    // Retry only what failed: a loaded request is not fetched again.
    const retry = () => {
      if (needReveal && (reveal.error || !reveal.data)) void reveal.reload();
      if (req.error || !req.data) void req.reload();
    };
    return (
      <Screen padded={false}>
        {header}
        <ErrorState
          error={limited ? undefined : err}
          message={
            limited
              ? waitSeconds > 0
                ? `${t('journey.contact.rateLimited')} ${t('journey.contact.retryIn', { count: waitSeconds })}`
                : t('journey.contact.rateLimited')
              : undefined
          }
          onRetry={waitSeconds > 0 ? undefined : retry}
        />
      </Screen>
    );
  }

  const request = req.data;
  const offer = request.offers.find((o) => o.id === offerId);
  const contact: TraderContact | null = offer?.contact
    ? {
        trader: {
          id: offer.trader.id,
          companyName: offer.trader.companyName,
          logo: offer.trader.logo,
          rating: offer.trader.rating,
          isVerified: offer.trader.isVerified,
          address: offer.contact.address,
          openingHours: offer.contact.openingHours ?? null,
          openingStatus: offer.contact.openingStatus ?? null,
        },
        phone: offer.contact.phone,
        whatsapp: offer.contact.whatsapp,
        whatsappUrl: offer.contact.whatsappUrl,
      }
    : reveal.data ?? null;
  if (!offer || !contact) {
    return (
      <Screen padded={false}>
        {header}
        <EmptyState icon="search-outline" title={t('market.detail.offerNotFound')} />
      </Screen>
    );
  }
  const name = contact.trader.companyName;
  const price = formatMoney(offer.total ?? Number(offer.minPrice), offer.currency, request.country.currencyDecimals, locale);
  const message = t('market.contact.whatsappMessage', { title: request.title, ref: request.reference });
  const where = [contact.trader.address, openingLine(contact.trader.openingStatus, t)].filter(Boolean).join(' · ');
  // The server's ask time once the reveal is recorded; before that, the configured delay.
  const askAt = request.dealAskAt ? new Date(request.dealAskAt).getTime() : NaN;
  const delayMs = contact.dealAskDelayMs ?? request.dealAskDelayMs;
  // After a final deal answer the server clears dealAskAt: nothing more will be asked.
  const finalAnswer = !!request.deal && request.deal.outcome !== 'NOT_YET';
  const askLine = finalAnswer
    ? ''
    : Number.isFinite(askAt)
    ? askAt > Date.now()
      ? t('journey.contact.askIn', { when: relativeTime(askAt, t) })
      : t('journey.contact.askLater')
    : delayMs
      ? t('journey.contact.askIn', { when: relativeTime(Date.now() + delayMs, t) })
      : t('journey.contact.askLater');
  const answered = !!request.deal && request.deal.outcome !== 'NOT_YET';
  const rateOpen = !offer.myReview && !!offer.rateableAt && new Date(offer.rateableAt).getTime() <= Date.now();

  const actions: Array<{ key: string; icon: IconName; label: string; onPress: () => void; primary?: boolean; color?: string }> = [];
  if (contact.phone) actions.push({ key: 'call', icon: 'call-outline', label: t('journey.contact.call'), onPress: () => void callPhone(contact.phone!), primary: true });
  if (contact.whatsappUrl) actions.push({ key: 'wa', icon: 'logo-whatsapp', label: t('journey.contact.whatsapp'), onPress: () => void openWhatsApp(contact.whatsappUrl!, message), color: c.whatsapp, primary: !contact.phone });
  if (contact.trader.address) {
    actions.push({
      key: 'map',
      icon: 'location-outline',
      label: t('journey.contact.location'),
      onPress: () => void openUrl(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.trader.address!)}`),
    });
  }

  return (
    <Screen scroll refreshing={req.refreshing} onRefresh={() => void req.refresh()}>
      {header}
      <FloorIndicator steps={marketFloors(t)} current={offerFloor({ ...offer, contacted: true }, request.deal)} size="md" style={styles.floors} />

      <Rise>
        <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.xl }, elevation(1)]}>
          <Avatar name={name} uri={contact.trader.logo} size={64} square tone="ink" />
          <Text variant="heading" center style={styles.name}>
            {name}
          </Text>
          {contact.phone ? (
            <Text tabular selectable style={[styles.phone, { color: c.text }]} accessibilityLabel={contact.phone}>
              {formatPhone(contact.phone)}
            </Text>
          ) : (
            <Text variant="small" tone="muted">
              {mt('market.contact.noChannels')}
            </Text>
          )}
          {where ? (
            <Text variant="small" tone="muted" center selectable>
              {where}
            </Text>
          ) : null}
          {contact.trader.openingHours?.note ? (
            <Text variant="small" tone="faint" center>
              {contact.trader.openingHours.note}
            </Text>
          ) : null}
        </View>
      </Rise>

      {actions.length ? (
        <Rise index={1}>
          <View style={styles.actions}>
            {actions.map((a) => (
              <Pressable
                key={a.key}
                onPress={a.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${a.label} ${name}`}
                style={({ pressed }) => [
                  styles.action,
                  { borderRadius: theme.radius.md, backgroundColor: a.primary ? c.action : c.card, opacity: pressed ? 0.85 : 1 },
                  a.primary ? null : elevation(1),
                ]}
              >
                <Icon name={a.icon} size={24} color={a.primary ? c.onAction : a.color ?? c.text} />
                <Text variant="label" style={{ color: a.primary ? c.onAction : c.text }}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Rise>
      ) : null}

      <View style={[styles.note, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
        <Icon name="information-circle-outline" size={20} color={c.actionText} />
        <Text variant="small" style={styles.flex}>
          {mt('journey.contact.mention', { price })} {askLine}
        </Text>
      </View>

      {!answered && (request.revealedTraders?.length ?? 0) > 0 ? (
        <Button label={t('journey.contact.didYouBuy')} variant="outline" icon="bag-check-outline" fullWidth onPress={() => setDealOpen(true)} />
      ) : null}

      {offer.myReview ? (
        <View style={styles.inline}>
          <Text variant="label">{t('market.offer.yourRating')}</Text>
          <Stars rating={offer.myReview.rating} size={18} />
        </View>
      ) : rateOpen ? (
        <Card>
          <RateForm
            offerId={offer.id}
            traderName={name}
            onDone={(review) => req.setData((r) => (r ? { ...r, offers: r.offers.map((o) => (o.id === offer.id ? { ...o, myReview: review } : o)) } : r))}
          />
        </Card>
      ) : (
        <Text variant="small" tone="faint" center>
          {offer.rateableAt ? t('market.rate.laterFrom', { date: formatDate(offer.rateableAt, locale, true) }) : mt('market.rate.later')}
        </Text>
      )}

      <Button label={t('market.rate.viewRequest')} variant="ghost" fullWidth onPress={() => router.navigate({ pathname: '/request/[id]', params: { id: request.id } })} />

      <DealSheet visible={dealOpen} onClose={() => setDealOpen(false)} request={request} traderId={contact.trader.id} onDone={() => void req.refresh()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  floors: { paddingHorizontal: 8 },
  card: { padding: 20, alignItems: 'center', gap: 12 },
  name: { fontSize: 17 },
  phone: { fontSize: 24, fontWeight: '700', letterSpacing: 0.5, writingDirection: 'ltr' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, height: 80, alignItems: 'center', justifyContent: 'center', gap: 8 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
});
