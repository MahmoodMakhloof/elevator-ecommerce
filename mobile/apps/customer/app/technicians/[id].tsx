/**
 * OWNER: agent "PROVIDERS". A provider's public profile (GET /providers/:id):
 * badge, services, coverage, brands, portfolio, stats and reviews. «تواصل»
 * reveals the phone/WhatsApp (recorded; a rating is allowed 24 h after it).
 * Phones are never shown before that tap. `?rate=1` (rating reminder) scrolls
 * nothing special: the rating box is shown whenever a contact exists.
 */

import { useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Icon,
  DetailSkeleton, Screen,
  SectionHeader,
  Stars,
  Text,
  TrustCard,
  apiErrorMessage,
  formatDate,
  localizedName,
  servicesApi,
  contractsApi,
  toast,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { ContactSheet } from '../../src/features/services/ContactSheet';
import { RateBox } from '../../src/features/services/RateBox';
import { DealBox, TrustBadges } from '../../src/features/services/ContractKit';
import { ReportSheet } from '../../src/features/services/ReportSheet';
import { WorkGallery } from '../../src/features/services/WorkGallery';
import { useRequireAuth } from '../../src/lib/auth';

export default function ProviderProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const requireAuth = useRequireAuth();
  const { data: p, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => servicesApi.getProvider(String(id), signal), [id]);
  const [contact, setContact] = useState<servicesApi.ProviderContact | null>(null);
  const [contacting, setContacting] = useState(false);
  const [reporting, setReporting] = useState(false);

  if (loading && !p) return <DetailSkeleton />;
  if (error || !p) return <ErrorState error={error} onRetry={reload} />;

  const onContact = async () => {
    if (!requireAuth()) return;
    setContacting(true);
    try {
      const c = await servicesApi.contactProvider(p.id);
      setContact(c);
      setData((prev) =>
        prev ? { ...prev, me: { isOwner: false, myReview: null, ...prev.me, contactedAt: prev.me?.contactedAt ?? new Date().toISOString(), revealId: c.revealId, rateableAt: c.rateableAt } } : prev,
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.contact.failed')));
    } finally {
      setContacting(false);
    }
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('services.screens.provider') }} />
      <View style={styles.gap}>
        <View style={styles.head}>
          <Avatar name={p.displayName} uri={p.logo} size={72} />
          <View style={styles.flex}>
            <Text variant="title">{p.displayName}</Text>
            <View style={styles.row}>
              <Icon name="shield-checkmark" size={16} color={theme.colors.success} />
              <Text variant="small" tone="success">
                {t(`services.kind.${p.kind}`)} · {t('services.profile.verified')}
              </Text>
            </View>
            <View style={styles.row}>
              {p.ratingCount > 0 ? <Stars rating={p.rating} size={14} /> : null}
              <Text variant="small" tone="muted">
                {p.ratingCount > 0 ? t('services.directory.reviews', { count: p.ratingCount }) : t('services.directory.noReviews')}
              </Text>
            </View>
            {p.responseRate != null ? (
              <Text variant="small" tone="muted">
                {t('services.directory.responseRate', { rate: p.responseRate })}
              </Text>
            ) : null}
            {p.yearsExperience ? (
              <Text variant="small" tone="muted">
                {t('services.directory.years', { count: p.yearsExperience })}
              </Text>
            ) : null}
          </View>
        </View>
        <TrustBadges trust={p.trust} full />
        <TrustCard target={{ by: 'provider', id: p.id }} />
        {p.bio ? <Text>{p.bio}</Text> : null}
        {!p.acceptingJobs ? <Badge label={t('services.profile.notAccepting')} tone="warning" /> : null}

        {p.me?.isOwner ? (
          <Text tone="muted">{t('services.profile.ownProfile')}</Text>
        ) : (
          <View style={styles.gapSm}>
            <Button label={t('services.profile.contact')} icon="logo-whatsapp" variant="whatsapp" size="lg" fullWidth loading={contacting} onPress={() => void onContact()} />
            <Text variant="caption" tone="muted">
              {t('services.profile.contactHint')}
            </Text>
            <Button label={t('services.profile.requestFromAll')} variant="outline" fullWidth onPress={() => router.push('/technicians/request')} />
          </View>
        )}

        {p.me?.revealId ? (
          <RateBox
            rateableAt={p.me.rateableAt}
            myReview={p.me.myReview}
            submit={(input) => servicesApi.rateProvider(p.id, input)}
            onDone={(review) => setData((prev) => (prev && prev.me ? { ...prev, me: { ...prev.me, myReview: { ...review, excludedReason: null } } } : prev))}
          />
        ) : null}
        {p.me?.deal?.revealId ? (
          <DealBox
            deal={p.me.deal}
            submit={(input) => contractsApi.answerRevealDeal(p.me!.deal!.revealId!, input)}
            onDone={(d) => setData((prev) => (prev && prev.me ? { ...prev, me: { ...prev.me, deal: { ...d, revealId: prev.me.deal?.revealId } } } : prev))}
          />
        ) : null}

        <SectionHeader title={t('services.profile.services')} />
        <View style={styles.wrap}>
          {p.categories.map((c) => (
            <Badge key={c.id} label={localizedName(c, locale)} tone="primary" />
          ))}
        </View>
        {p.otherServices ? (
          <Text variant="caption" tone="muted">
            {t('services.profile.otherServices', { list: p.otherServices })}
          </Text>
        ) : null}

        {p.works?.length ? (
          <>
            <SectionHeader title={t('services.profile.works')} />
            <WorkGallery groups={p.works} />
          </>
        ) : null}

        <SectionHeader title={t('services.profile.coverage')} />
        <Text>
          {p.coversWholeCountry
            ? t('services.profile.wholeCountry', { country: localizedName(p.country, locale) })
            : p.regions.map((r) => localizedName(r, locale)).join(' · ')}
        </Text>

        {p.brands.length ? (
          <>
            <SectionHeader title={t('services.profile.brands')} />
            <Text>{p.brands.join(' · ')}</Text>
          </>
        ) : null}

        {p.portfolio.length ? (
          <>
            <SectionHeader title={p.works?.length ? t('services.profile.gallery') : t('services.profile.portfolio')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
              {p.portfolio.map((uri) => (
                <Image key={uri} source={{ uri }} style={[styles.photo, { borderRadius: theme.radius.md }]} accessibilityIgnoresInvertColors />
              ))}
            </ScrollView>
          </>
        ) : null}

        <SectionHeader title={t('services.profile.reviews')} />
        {p.reviews.items.length ? (
          p.reviews.items.map((r) => (
            <Card key={r.id}>
              <View style={styles.gapSm}>
                <View style={styles.row}>
                  <Stars rating={r.rating} size={12} />
                  <Text variant="small" tone="muted">
                    {r.authorName ?? ''} · {formatDate(r.createdAt, locale)}
                  </Text>
                  {r.confirmedDeal ? <Badge label={t('contracts.deal.confirmed')} tone="success" /> : null}
                </View>
                {r.comment ? <Text>{r.comment}</Text> : null}
              </View>
            </Card>
          ))
        ) : (
          <Text tone="muted">{t('services.directory.noReviews')}</Text>
        )}

        {!p.me?.isOwner ? (
          <Button
            label={t('services.profile.report')}
            variant="ghost"
            icon="flag-outline"
            onPress={() => {
              if (requireAuth()) setReporting(true);
            }}
          />
        ) : null}
      </View>
      <ContactSheet visible={!!contact} onClose={() => setContact(null)} name={p.displayName} contact={contact} />
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} target={{ targetType: 'PROVIDER', providerId: p.id }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  gapSm: { gap: 6 },
  head: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flex: { flex: 1, gap: 4 },
  photo: { width: 140, height: 105 },
});
