import { View } from 'react-native';
import { Button, Card, Price, Text, formatDate, useI18n, useTheme, type projectsApi } from '@montra/core';

/**
 * A saved Cabin Studio design. Drafts can be ordered natively (the backend
 * re-prices on submit) or shared; editing happens in the studio.
 */
export function CabinDesignCard({
  design,
  onOrder,
  onShare,
  onDelete,
  onFactoryOffers,
  busy,
}: {
  design: projectsApi.CabinDesign;
  onOrder: () => void;
  onShare: () => void;
  onDelete: () => void;
  /** «اطلب عروض من مصانع»: a tender draft from this design. */
  onFactoryOffers?: () => void;
  busy?: boolean;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const draft = design.status === 'DRAFT';
  const name = design.name || t('projects.cabin.untitled');
  const dims = t('projects.cabin.dims', { w: design.widthMm, d: design.depthMm, h: design.heightMm });
  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subheading" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption">
          {t(`projects.cabin.type.${design.elevatorType}`)} · {dims}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="caption">{formatDate(design.updatedAt, locale)}</Text>
          {Number(design.estimatedPrice) > 0 ? <Price amount={design.estimatedPrice} currency={design.currency} variant="label" /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
          {draft ? <Button label={t('projects.cabin.order')} size="sm" variant="electric" icon="cart-outline" onPress={onOrder} disabled={busy} accessibilityLabel={`${t('projects.cabin.order')} ${name}`} /> : (
            <Text variant="label" tone="success">{t('projects.cabin.ordered')}</Text>
          )}
          {draft && onFactoryOffers ? (
            <Button label={t('projects.cabin.factoryOffers')} size="sm" variant="outline" icon="business-outline" onPress={onFactoryOffers} disabled={busy} accessibilityLabel={`${t('projects.cabin.factoryOffers')} ${name}`} />
          ) : null}
          <Button label={t('common.share')} size="sm" variant="outline" icon="share-outline" onPress={onShare} disabled={busy} accessibilityLabel={`${t('common.share')} ${name}`} />
          {draft ? <Button label={t('common.delete')} size="sm" variant="ghost" icon="trash-outline" onPress={onDelete} disabled={busy} accessibilityLabel={`${t('common.delete')} ${name}`} /> : null}
        </View>
      </View>
    </Card>
  );
}
