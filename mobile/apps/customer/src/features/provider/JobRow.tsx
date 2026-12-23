/** OWNER: agent "PROVIDERS". One job in the provider inbox. */

import { StyleSheet, View } from 'react-native';
import { Badge, Card, Text, formatMoney, localizedName, placeLabel, relativeTime, useI18n, useTheme, type Money, type servicesApi } from '@montra/core';

export function JobRow({ job, onPress }: { job: servicesApi.ProviderInboxItem; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const unseen = !job.seen && !job.myOffer;
  const mine = job.myOffer;
  const money = (v: Money | null) => formatMoney(v, mine?.currency ?? job.country.currency, job.country.currencyDecimals, locale);
  // As the customer reads it: which amount is the visit and which the work («0 ج.م» said neither).
  const offered = mine
    ? [
        mine.visitFee == null ? null : Number(mine.visitFee) > 0 ? t('services.job.visitFeeIs', { amount: money(mine.visitFee) }) : t('services.job.freeVisit'),
        mine.estimateMin != null ? t('provider.inbox.estimateFrom', { amount: money(mine.estimateMin) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  return (
    <Card onPress={onPress} accessibilityLabel={job.title} style={unseen ? { borderColor: theme.colors.electric } : undefined}>
      <View style={styles.gap}>
        <View style={styles.row}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.flex}>
            {job.title}
          </Text>
          {job.urgent ? <Badge label={t('provider.inbox.urgent')} tone="danger" /> : null}
        </View>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {localizedName(job.category, locale)} · {placeLabel(job, locale)} · {relativeTime(job.createdAt, t)}
        </Text>
        {job.requester.proType ? (
          <Text variant="small" tone="muted">
            {job.requester.proType === 'COMPANY' ? t('provider.inbox.requesterCompany') : t('provider.inbox.requesterTechnician')}
            {job.requester.companyName ? ` · ${job.requester.companyName}` : ''}
          </Text>
        ) : null}
        {job.myOffer ? (
          <View style={[styles.row, styles.wrap]}>
            <Badge label={t('provider.inbox.myOffer')} tone="primary" />
            {offered ? (
              <Text variant="small" tabular>
                {offered}
              </Text>
            ) : null}
            {job.myOffer.contacted ? <Badge label={t('provider.inbox.contacted')} tone="success" /> : null}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  wrap: { flexWrap: 'wrap', rowGap: 4 },
});
