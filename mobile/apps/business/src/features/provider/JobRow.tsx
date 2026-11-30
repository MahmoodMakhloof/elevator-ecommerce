/** OWNER: agent "PROVIDERS". One job in the provider inbox. */

import { StyleSheet, View } from 'react-native';
import { Badge, Card, Text, formatMoney, localizedName, placeLabel, relativeTime, useI18n, useTheme, type servicesApi } from '@montra/core';

export function JobRow({ job, onPress }: { job: servicesApi.ProviderInboxItem; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const unseen = !job.seen && !job.myOffer;
  return (
    <Card onPress={onPress} accessibilityLabel={job.title} style={unseen ? { borderColor: theme.colors.electric } : undefined}>
      <View style={styles.gap}>
        <View style={styles.row}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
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
          <View style={styles.row}>
            <Badge label={t('provider.inbox.myOffer')} tone="primary" />
            {job.myOffer.visitFee != null ? (
              <Text variant="small">{formatMoney(job.myOffer.visitFee, job.myOffer.currency, job.country.currencyDecimals, locale)}</Text>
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
});
