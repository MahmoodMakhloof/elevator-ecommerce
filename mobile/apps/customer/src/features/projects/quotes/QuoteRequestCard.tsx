import { View } from 'react-native';
import { Card, Price, Text, formatDate, useI18n, useTheme, projectsApi } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/** One of my quote requests: reference, lines, Montra's total once priced. */
export function QuoteRequestCard({ quote, onPress }: { quote: projectsApi.MyQuoteRequest; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${quote.reference}, ${t(`projects.status.quote.${quote.status}`)}`}>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="subheading" style={{ flex: 1, writingDirection: 'ltr', textAlign: 'left' }}>
            {quote.reference}
          </Text>
          <StatusBadge kind="quote" status={quote.expired ? 'EXPIRED' : quote.status} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="caption">
            {t('projects.quotes.lines', { count: quote.lineCount })} · {formatDate(quote.createdAt, locale)}
          </Text>
          {quote.total != null ? <Price amount={quote.total} currency={projectsApi.DEFAULT_CURRENCY} /> : <Text variant="caption">{t('projects.quotes.awaitingPrice')}</Text>}
        </View>
      </View>
    </Card>
  );
}
