/**
 * OWNER: agent "TENDERS". Bidders: open tenders (teasers only) and the ones I
 * joined. Reached from «خدمات» More (companies) and trader More (SUPPLY tenders).
 */
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  ListSkeleton,
  SegmentedTabs,
  Text,
  formatDate,
  formatMoney,
  localizedName,
  tendersApi,
  useApi,
  useCountries,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { ServiceLine, ServicePicker, TenderStatusBadge } from '../../../src/features/tenders/kit';
import { TeaserTrust } from '../../../src/features/services/ContractKit';
import { VerifyCard } from '../../../src/features/account/VerifyCard';
import { useProStatus } from '../../../src/features/account/useProStatus';
import { signedInOnly } from '../../../src/components/signedInOnly';

type Tab = 'open' | 'mine';

/** Why no tender shows, with the one step that opens them: the company's service profile, or its verification. */
function NotEligible() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const pro = useProStatus();
  if (user?.proType === 'COMPANY' && user.proVerifiedAt && !user.serviceProviderId) {
    return (
      <EmptyState
        icon="person-add-outline"
        title={t('bids.list.noProfileTitle')}
        message={t('bids.list.noProfileBody')}
        action={{ label: t('provider.inbox.createProfile'), onPress: () => router.push('/provider/edit') }}
      />
    );
  }
  if (pro.role === 'COMPANY' && pro.state !== 'verified') return <VerifyCard pro={pro} />;
  return <EmptyState icon="briefcase-outline" title={t('bids.list.notEligibleTitle')} message={t('bids.list.notEligible')} />;
}

function BidderTendersScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: countries } = useCountries(true);
  const [tab, setTab] = useState<Tab>('open');
  const [service, setService] = useState<tendersApi.TenderService | null>(null);
  const elig = useApi(() => tendersApi.eligibility(), []);
  const open = useApi(
    () => (elig.data?.eligible ? tendersApi.browse({ service: service ?? undefined }) : Promise.resolve(null)),
    [elig.data?.eligible, service],
  );
  const mine = useApi(() => tendersApi.participations(), []);
  const current = tab === 'open' ? open : mine;

  const place = (item: tendersApi.TenderTeaser) => {
    if (item.region) return localizedName(item.region, locale);
    const country = countries?.find((c) => c.code === item.countryCode);
    return country ? localizedName(country, locale) : null;
  };

  const row = (item: tendersApi.TenderTeaser, extra?: string) => (
    <Card onPress={() => router.push({ pathname: '/provider/tenders/[id]', params: { id: item.id } } as Href)} accessibilityLabel={item.title} style={styles.card}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.title} numberOfLines={2}>{item.title}</Text>
        <TenderStatusBadge status={item.status} />
      </View>
      <ServiceLine services={item.services} />
      <Text variant="small" tone="muted" style={styles.detail}>
        {[place(item), t('bids.list.lines', { count: item.linesCount }), item.filesCount ? t('bids.list.files', { count: item.filesCount }) : null].filter(Boolean).join(' · ')}
      </Text>
      <TeaserTrust teaser={item} />
      <View style={[styles.foot, { borderTopColor: theme.colors.divider }]}>
        <Icon name="time-outline" size={16} color={theme.colors.textMuted} />
        <Text variant="small" style={[styles.detail, styles.flex]}>{t('bids.list.deadlineAt', { date: formatDate(item.deadline, locale, true) })}</Text>
        {extra ? (
          <Badge label={extra} tone="electric" />
        ) : (
          <Text variant="small" tone={item.entryFee ? 'default' : 'success'} style={styles.detail}>
            {item.entryFee ? t('bids.list.entryFee', { fee: formatMoney(item.entryFee, item.currency, item.currencyDecimals, locale) }) : t('bids.list.entryFree')}
          </Text>
        )}
      </View>
    </Card>
  );

  if (elig.loading && !elig.data) return <ListSkeleton rows={4} height={96} />;
  if (elig.error && !elig.data) return <ErrorState error={elig.error} onRetry={elig.reload} />;

  const eligible = !!elig.data?.eligible;
  // Nothing to list yet, open or joined: one reason and its next step, not two empty tabs under it.
  if (!eligible && !mine.data?.items.length) {
    return (
      <>
        <Stack.Screen options={{ title: t('bids.screens.list') }} />
        {mine.loading ? <ListSkeleton rows={4} height={96} /> : <View style={styles.top}><NotEligible /></View>}
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: t('bids.screens.list') }} />
      <View style={styles.top}>
        {!eligible ? <NotEligible /> : null}
        <SegmentedTabs<Tab>
          options={[
            { key: 'open', label: t('bids.list.open') },
            { key: 'mine', label: t('bids.list.mine') },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'open' && eligible ? (
          <ServicePicker
            countryCode={elig.data?.countryCode ?? null}
            selected={service ? [service] : []}
            onToggle={(s) => setService(service === s ? null : s)}
            allLabel={t('bids.list.allServices')}
            onAll={() => setService(null)}
          />
        ) : null}
      </View>
      {current.loading && !current.data ? (
        <ListSkeleton rows={4} height={96} />
      ) : current.error && !current.data ? (
        <ErrorState error={current.error} onRetry={current.reload} />
      ) : tab === 'open' ? (
        <FlatList
          contentContainerStyle={styles.list}
          data={open.data?.items ?? []}
          keyExtractor={(x) => x.id}
          refreshing={open.refreshing}
          onRefresh={open.refresh}
          ListFooterComponent={<Text variant="caption" tone="muted">{t('bids.list.intro')}</Text>}
          ListEmptyComponent={eligible ? <EmptyState icon="hammer-outline" title={t('bids.list.empty')} /> : null}
          renderItem={({ item }) => row(item, item.myStatus === 'JOINED' ? t('bids.list.joined') : undefined)}
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={mine.data?.items ?? []}
          keyExtractor={(x) => x.id}
          refreshing={mine.refreshing}
          onRefresh={mine.refresh}
          ListEmptyComponent={<EmptyState icon="hammer-outline" title={t('bids.list.emptyMine')} />}
          renderItem={({ item }) =>
            row(
              item,
              item.won
                ? t('bids.list.won')
                : item.myBid?.status === 'SUBMITTED'
                  ? t('bids.list.bidSent')
                  : item.myStatus === 'PENDING_PAYMENT'
                    ? t('bids.list.awaitingPayment')
                    : t('bids.list.noBid'),
            )
          }
        />
      )}
    </>
  );
}

export default signedInOnly('bids.screens.list', BidderTendersScreen);

const styles = StyleSheet.create({
  top: { padding: 16, gap: 12 },
  list: { padding: 16, paddingTop: 0, gap: 12 },
  card: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontSize: 15, lineHeight: 22 },
  detail: { fontSize: 13 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, paddingTop: 10, marginTop: 4 },
  flex: { flex: 1 },
});
