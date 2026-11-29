import { View } from 'react-native';
import { Badge, Text, useI18n, useTheme, type Requester } from '@montra/core';

/**
 * Who is asking — verified technician / company or a plain customer — and how
 * active they are on Montra. Never the person's name or phone: contact only
 * happens when the customer picks an offer.
 */
export function RequesterBadge({ requester }: { requester: Requester }) {
  const { t } = useI18n();
  const theme = useTheme();
  const verified = requester.proType !== null;
  const label =
    requester.proType === 'COMPANY'
      ? t('trader.requester.company')
      : requester.proType === 'TECHNICIAN'
        ? t('trader.requester.technician')
        : t('trader.requester.individual');
  const icon = requester.proType === 'COMPANY' ? 'business-outline' : requester.proType === 'TECHNICIAN' ? 'construct-outline' : 'person-outline';
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm }}>
      <Badge label={label} tone={verified ? 'success' : 'neutral'} icon={verified ? 'shield-checkmark' : icon} />
      <Text variant="small">{t('trader.requester.requestsCount', { count: requester.requestsCount })}</Text>
    </View>
  );
}
