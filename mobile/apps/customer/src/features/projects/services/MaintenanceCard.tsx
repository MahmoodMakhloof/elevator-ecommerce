import { View } from 'react-native';
import { Card, Price, Text, formatDate, useI18n, useTheme, projectsApi } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/** A maintenance contract: period, monthly price, and whether an invoice is waiting. */
export function MaintenanceCard({ contract, onPress }: { contract: projectsApi.MaintenanceContract; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const unpaid = contract.invoices.filter((i) => i.status === 'UNPAID').length;
  const title = t('projects.maintenance.contractTitle', { ref: contract.referenceCode });
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}, ${t(`projects.status.maintenance.${contract.status}`)}`}>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="subheading" style={{ flex: 1 }} numberOfLines={1}>
            {title}
          </Text>
          <StatusBadge kind="maintenance" status={contract.status} />
        </View>
        <Text variant="caption">
          {formatDate(contract.startDate, locale)} – {formatDate(contract.endDate, locale)}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="caption">{t('projects.maintenance.perMonth')}</Text>
          <Price amount={contract.monthlyPrice} currency={projectsApi.DEFAULT_CURRENCY} variant="label" />
        </View>
        {unpaid > 0 ? (
          <Text variant="label" tone="warning">
            {t('projects.maintenance.unpaidInvoices', { count: unpaid })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
