/**
 * Trust profile card (docs/TRUST_PROFILE.md; web: frontend-client/components/trust/TrustCard.tsx).
 * Content mirrors the web card: badges, verifications, overall rating, per-market ratings, confirmed deals, upheld
 * reports, member since. `TrustCard` renders nothing while loading or when there is no profile (e.g. 404), like the
 * web card, so it never blocks the screen it sits on. `TrustCardView` takes an already-loaded profile.
 */
import { StyleSheet, View } from 'react-native';
import { getTrust, type PublicTrustProfile, type TrustTarget } from '../api/trust';
import { useApi } from '../hooks/useApi';
import { formatDate } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Badge } from './Badge';
import { Card } from './Card';
import { SectionHeader } from './SectionHeader';
import { Stars } from './Stars';
import { Text } from './Text';

export interface TrustCardProps {
  target: TrustTarget;
  /** Show the «ملف الثقة» heading (off when the host screen already titles it). */
  title?: boolean;
}

export function TrustCard({ target, title = true }: TrustCardProps) {
  const key = target.by === 'me' ? 'me' : `${target.by}:${target.id}`;
  const { data } = useApi((signal) => getTrust(target, signal), [key]);
  if (!data) return null;
  return <TrustCardView trust={data} title={title} />;
}

export function TrustCardView({ trust: tr, title = true }: { trust: PublicTrustProfile; title?: boolean }) {
  const { t, locale } = useI18n();
  const markets: Array<[string, { average: number; count: number }]> = [
    [t('common.trust.openMarket'), tr.ratings.openMarket],
    [t('common.trust.services'), tr.ratings.services],
    [t('common.trust.used'), tr.ratings.used],
  ];
  const dealParts: Array<[string, number]> = [
    [t('common.trust.openMarket'), tr.deals.openMarket],
    [t('common.trust.services'), tr.deals.services],
    [t('common.trust.used'), tr.deals.used],
    [t('common.trust.tenders'), tr.deals.tenders],
  ];
  const pro = tr.verifications.professional;
  return (
    <View>
      {title ? <SectionHeader title={t('common.trust.title')} /> : null}
      <Card>
        <View style={styles.gap}>
          <View style={styles.wrap}>
            {tr.badges.map((b) => (
              <Badge key={b} label={t(`common.trust.badge.${b}`)} tone="success" icon="checkmark-circle" />
            ))}
            {tr.verifications.phone ? <Badge label={t('common.trust.phone')} /> : null}
            {tr.verifications.business ? <Badge label={t('common.trust.business')} /> : null}
            {pro ? <Badge label={pro === 'COMPANY' ? t('common.trust.company') : t('common.trust.technician')} /> : null}
          </View>
          {tr.ratings.overall.count > 0 ? (
            <View style={styles.row}>
              <Stars rating={tr.ratings.overall.average} size={16} />
              <Text variant="small">
                {t('common.trust.overall', { rating: tr.ratings.overall.average.toFixed(1), count: tr.ratings.overall.count })}
              </Text>
            </View>
          ) : (
            <Text variant="small" tone="muted">
              {t('common.trust.noRatings')}
            </Text>
          )}
          {markets
            .filter(([, r]) => r.count > 0)
            .map(([label, r]) => (
              <Text key={label} variant="caption" tone="muted">
                {label}: {r.average.toFixed(1)} ({r.count})
              </Text>
            ))}
          <Text variant="small">
            {t('common.trust.deals')}: {tr.deals.total}
          </Text>
          {tr.deals.total > 0 ? (
            <Text variant="caption" tone="muted">
              {dealParts
                .filter(([, n]) => n > 0)
                .map(([l, n]) => `${l} ${n}`)
                .join(' · ')}
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {t('common.trust.reports')}: {tr.reports.count} · {t('common.trust.memberSince', { date: formatDate(tr.memberSince, locale) })}
          </Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
