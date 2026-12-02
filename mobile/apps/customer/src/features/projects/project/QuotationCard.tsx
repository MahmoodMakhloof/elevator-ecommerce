import { View } from 'react-native';
import { Button, Card, Icon, Price, Text, formatDate, useI18n, useTheme, projectsApi } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/**
 * The Montra quotation (عرض سعر مونترا): one total and a delivery estimate.
 * Montra compares supplier offers behind the scenes and never names them, so
 * this card is the customer's whole view of pricing. Three states: being
 * prepared (no quote yet), offered (accept = ترسية / reject), accepted.
 */
export function QuotationCard({
  quote,
  onAccept,
  onReject,
  accepting,
  compact,
  onOpen,
}: {
  quote: projectsApi.ProjectQuote | null;
  onAccept?: () => void;
  onReject?: () => void;
  accepting?: boolean;
  /** Summary mode for the project screen: tapping opens the full quotation. */
  compact?: boolean;
  onOpen?: () => void;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;

  if (!quote) {
    return (
      <Card onPress={onOpen} accessibilityLabel={t('projects.quotation.preparingTitle')}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
          <Icon name="hourglass-outline" size={28} color={c.warning} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="subheading">{t('projects.quotation.preparingTitle')}</Text>
            <Text variant="caption">{t('projects.quotation.preparingHint')}</Text>
          </View>
        </View>
      </Card>
    );
  }

  const accepted = quote.status === 'ACCEPTED';
  return (
    <Card onPress={compact ? onOpen : undefined} accessibilityLabel={compact ? t('projects.quotation.open') : undefined}>
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Icon name={accepted ? 'checkmark-circle' : 'pricetag-outline'} size={22} color={accepted ? c.success : c.electric} />
          <Text variant="subheading" style={{ flex: 1 }}>
            {accepted ? t('projects.quotation.acceptedTitle') : t('projects.quotation.readyTitle')}
          </Text>
          <StatusBadge kind="projectQuote" status={quote.status} />
        </View>
        <View style={{ gap: 2 }}>
          <Text variant="caption">{t('projects.quotation.total')}</Text>
          <Price amount={quote.customerPrice} currency={projectsApi.DEFAULT_CURRENCY} variant="title" />
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.lg, flexWrap: 'wrap' }}>
          <Text variant="caption">{t('projects.quotation.delivery', { count: quote.deliveryDays })}</Text>
          <Text variant="caption">{t('projects.quotation.publishedOn', { date: formatDate(quote.publishedAt, locale) })}</Text>
        </View>
        {!compact && !accepted ? (
          <>
            <Text variant="caption">{t('projects.quotation.awardHint')}</Text>
            <Button label={t('projects.quotation.accept')} variant="electric" icon="ribbon-outline" onPress={onAccept} loading={accepting} fullWidth />
            <Button label={t('projects.quotation.reject')} variant="ghost" onPress={onReject} disabled={accepting} fullWidth />
          </>
        ) : null}
        {compact ? (
          <Text variant="label" tone="electric">
            {accepted ? t('projects.quotation.viewOrders') : t('projects.quotation.reviewAndAward')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
