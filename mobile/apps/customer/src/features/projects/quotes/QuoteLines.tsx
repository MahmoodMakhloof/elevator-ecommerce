import { Image, StyleSheet, View } from 'react-native';
import { Card, Divider, Icon, Price, Text, assetUrl, localizedName, useI18n, useTheme, projectsApi } from '@montra/core';

/** Lines of a quote request with Montra's prices (or "awaiting price"), then the totals. */
export function QuoteLines({ quote }: { quote: projectsApi.QuoteRequestView }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const cur = projectsApi.DEFAULT_CURRENCY;
  return (
    <Card padded={false}>
      {quote.items.map((line, i) => {
        const img = assetUrl(line.image);
        return (
          <View key={line.id} style={[styles.row, { gap: theme.spacing.md, padding: theme.spacing.md }, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
            <View style={[styles.thumb, { backgroundColor: c.muted, borderRadius: theme.radius.md }]}>
              {img ? <Image source={{ uri: img }} style={styles.thumb} accessibilityIgnoresInvertColors /> : <Icon name="cube-outline" size={20} color={c.textMuted} />}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" numberOfLines={2}>
                {localizedName(line, locale)}
              </Text>
              <Text variant="caption" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>
                ×{line.quantity}
              </Text>
            </View>
            {line.lineTotal != null ? <Price amount={line.lineTotal} currency={cur} variant="label" /> : <Text variant="small">{t('projects.quotes.awaitingPrice')}</Text>}
          </View>
        );
      })}
      {quote.total != null ? (
        <View style={{ padding: theme.spacing.md, gap: theme.spacing.xs }}>
          <Divider />
          <Row label={t('projects.quotes.subtotal')} amount={quote.subtotal} />
          <Row label={t('projects.quotes.shipping')} amount={quote.shippingFee} freeLabel={t('projects.quotes.freeShipping')} />
          <Row label={t('projects.quotes.total')} amount={quote.total} strong />
        </View>
      ) : null}
    </Card>
  );
}

function Row({ label, amount, strong, freeLabel }: { label: string; amount: number | null; strong?: boolean; freeLabel?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 }}>
      <Text variant={strong ? 'bodyStrong' : 'caption'}>{label}</Text>
      {freeLabel && amount === 0 ? <Text variant="label" tone="success">{freeLabel}</Text> : <Price amount={amount} currency={projectsApi.DEFAULT_CURRENCY} variant={strong ? 'subheading' : 'label'} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 44, height: 44, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
