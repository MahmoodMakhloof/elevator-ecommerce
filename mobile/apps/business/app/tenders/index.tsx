/**
 * OWNER: agent "TENDERS". Bidders: open tenders (teasers only) and the ones I
 * joined. Reached from «خدمات» More (companies) and trader More (SUPPLY tenders).
 */
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Redirect, Stack, router, type Href } from 'expo-router';
import {
  Badge,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  ListSkeleton,
  SegmentedTabs,
  Text,
  formatDate,
  formatMoney,
  localizedName,
  tendersApi,
  useApi,
  useI18n,
  useSession,
} from '@montra/core';
import { SIGN_IN_ROUTE } from '../../src/lib/mode';
import { ServiceBadges, ServicePicker, TenderStatusBadge } from '../../src/features/tenders/kit';
import { TeaserTrust } from '../../src/features/tenders/TenderTrust';

type Tab = 'open' | 'mine';

export default function BidderTendersScreen() {
  const { t, locale } = useI18n();
  const status = useSession((s) => s.status);
  const [tab, setTab] = useState<Tab>('open');
  const [service, setService] = useState<tendersApi.TenderService | null>(null);
  const elig = useApi(() => tendersApi.eligibility(), []);
  const open = useApi(
    () => (elig.data?.eligible ? tendersApi.browse({ service: service ?? undefined }) : Promise.resolve(null)),
    [elig.data?.eligible, service],
  );
  const mine = useApi(() => tendersApi.participations(), []);
  const current = tab === 'open' ? open : mine;

  const row = (item: tendersApi.TenderTeaser, extra?: string) => (
    <Card onPress={() => router.push({ pathname: '/tenders/[id]', params: { id: item.id } } as Href)} accessibilityLabel={item.title}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>{item.title}</Text>
        <TenderStatusBadge status={item.status} />
      </View>
      <ServiceBadges services={item.services} />
      <Text variant="caption" tone="muted">
        {t('tenders.list.meta', {
          ref: item.reference,
          place: [localizedName(item.region ?? null, locale), item.countryCode].filter(Boolean).join(' · '),
          lines: item.linesCount,
          files: item.filesCount,
        })}
      </Text>
      <Text variant="caption">
        {`${t('tenders.list.deadlineAt', { date: formatDate(item.deadline, locale, true) })} · ${
          item.entryFee ? t('tenders.list.entryFee', { fee: formatMoney(item.entryFee, item.currency, item.currencyDecimals, locale) }) : t('tenders.list.entryFree')
        }`}
      </Text>
      <TeaserTrust teaser={item} />
      {extra ? <Badge label={extra} tone="electric" /> : null}
    </Card>
  );

  // A guest (or a deep link before sign-in) goes to sign-in like every other gated route.
  if (status === 'signedOut') return <Redirect href={SIGN_IN_ROUTE} />;
  // A cabin factory only sees cabin design requests for quotes (free): its own words.
  const factoryOnly = !!elig.data?.factory && !elig.data?.trader;
  const title = <Stack.Screen options={{ title: factoryOnly ? t('tenders.list.titleFactory') : t('tenders.screens.list') }} />;
  if (elig.loading && !elig.data) return <>{title}<ListSkeleton rows={4} height={96} /></>;
  if (elig.error && !elig.data) return <>{title}<ErrorState error={elig.error} onRetry={elig.reload} signInHref={SIGN_IN_ROUTE} /></>;

  return (
    <>
      {title}
      <View style={styles.top}>
        <Text variant="caption" tone="muted">{factoryOnly ? t('tenders.list.introFactory') : t('tenders.list.intro')}</Text>
        {!elig.data?.eligible ? <Text tone="warning">{t('tenders.list.notEligible')}</Text> : null}
        <SegmentedTabs<Tab>
          options={[
            { key: 'open', label: t('tenders.list.open') },
            { key: 'mine', label: t('tenders.list.mine') },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'open' && elig.data?.eligible && !factoryOnly ? (
          <ServicePicker
            countryCode={elig.data?.countryCode ?? null}
            selected={service ? [service] : []}
            onToggle={(s) => setService(service === s ? null : s)}
            allLabel={t('tenders.list.allServices')}
            onAll={() => setService(null)}
          />
        ) : null}
      </View>
      {current.loading && !current.data ? (
        <ListSkeleton rows={4} height={96} />
      ) : current.error && !current.data ? (
        <ErrorState error={current.error} onRetry={current.reload} signInHref={SIGN_IN_ROUTE} />
      ) : tab === 'open' ? (
        <FlatList
          contentContainerStyle={styles.list}
          data={open.data?.items ?? []}
          keyExtractor={(x) => x.id}
          refreshing={open.refreshing}
          onRefresh={open.refresh}
          ListEmptyComponent={elig.data?.eligible ? <EmptyState icon="hammer-outline" title={t('tenders.list.empty')} /> : null}
          renderItem={({ item }) => row(item, item.myStatus === 'JOINED' ? t('tenders.list.joined') : undefined)}
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={mine.data?.items ?? []}
          keyExtractor={(x) => x.id}
          refreshing={mine.refreshing}
          onRefresh={mine.refresh}
          ListEmptyComponent={<EmptyState icon="hammer-outline" title={t('tenders.list.emptyMine')} />}
          renderItem={({ item }) =>
            row(
              item,
              item.won
                ? t('tenders.list.won')
                : item.myBid?.status === 'SUBMITTED'
                  ? t('tenders.list.bidSent')
                  : item.myStatus === 'PENDING_PAYMENT'
                    ? t('tenders.list.awaitingPayment')
                    : t('tenders.list.noBid'),
            )
          }
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  top: { padding: 16, gap: 10 },
  list: { padding: 16, paddingTop: 0, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
